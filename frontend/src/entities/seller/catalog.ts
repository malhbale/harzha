import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { defaultPresentation, presentationPatch, type Appearance, type ShopSettings, type StorePresentation } from "../../shared/model/appearance.ts";
import { MAX_CATEGORY_MOVE, validMoveText, type CategoryMove } from "../../shared/model/category-move.ts";
import { parsePrice } from "../../shared/lib/money.ts";
import { productData, staleProduct } from "./product-input.ts";
import { isReservedCategory, type Product } from "../../shared/model/product.ts";
import { copySelection } from "./product-options.ts";
import { normalizeSettings } from "./catalog-settings.ts";

type StoredProduct = Product & { automaticPrice?: true };
export type Listing = StoredProduct & { archived: boolean; draft: boolean; revision?: string };

const listingColumns = `item, archived, draft, edit_version,
  (SELECT json_group_array(photoId ORDER BY rowid) FROM listing_images WHERE listingId=listings.id) AS gallery`;

function revision(row: Record<string, unknown>) {
  const fields = [row.item, row.archived, row.draft, row.gallery];
  // Keep the existing token until the first edit, including after migration.
  if (row.edit_version !== null) fields.push(row.edit_version);
  return createHash("sha256").update(JSON.stringify(fields)).digest("base64url");
}

export const staleShop = "Данные магазина изменились. Проверьте обновления перед сохранением.";
export const stalePublication = "Состав витрины изменился. Проверьте товары, оформление и контакты перед публикацией.";
export const staleCategory = "Категория изменилась. Проверьте обновления перед сохранением.";
export const staleFeatured = "Список товаров для закрепления изменился. Проверьте товары и сохраните оформление ещё раз.";
export const staleCategoryOrder = "Порядок или состав категорий изменился. Проверьте обновления перед сохранением.";

function shopRevision(owner: string, section: string, fields: unknown[]) {
  return createHash("sha256").update(JSON.stringify([owner, section, ...fields])).digest("base64url");
}

function designRevision(owner: string, style: Appearance, version: string | null) {
  const fields: unknown[] = [style.background, style.accent, style.headline, style.cover, style.logo];
  if (version || style.presentation) fields.push(version, style.presentation);
  return shopRevision(owner, "appearance", fields);
}

function infoRevision(owner: string, info: ShopSettings) {
  return shopRevision(owner, "settings", [info.description, info.deliveryInfo, info.whatsappPhone, info.telegramUsername]);
}

// An omitted image is retained, null explicitly removes it.
type ImageChanges = Partial<Record<"cover" | "logo", Uint8Array | null>>;

const visible = "archived=0 AND draft=0";
const hex = /^#[0-9a-f]{6}$/i;
const photoUrl = (id: string) => "/api/catalog/" + id;

function readPresentation(json: unknown): StorePresentation | undefined {
  if (typeof json !== "string") return;
  const presentation = presentationPatch(JSON.parse(json));
  if (presentation) return { ...defaultPresentation, ...presentation, featured: presentation.featured ?? [] };
}

function validCategory(name: string) {
  return !!name && name.length <= 48 && !isReservedCategory(name);
}

const newCategoryVersion = "lower(hex(randomblob(16)))";

function migrateCategories(db: DatabaseSync) {
  const columns = db.prepare("PRAGMA table_info(shop_categories)").all();
  if (columns.some(column => column.name === "revision")) return;
  if (columns.length) db.exec("ALTER TABLE shop_categories RENAME TO previous_shop_categories");
  // SQLite defaults also support the previous application's (owner, name) inserts.
  db.exec(`CREATE TABLE shop_categories(
    owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
    name TEXT NOT NULL,
    id TEXT NOT NULL UNIQUE DEFAULT (lower(
      hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' ||
      substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))
    )),
    revision TEXT NOT NULL UNIQUE DEFAULT (${newCategoryVersion}),
    PRIMARY KEY(owner,name)
  )`);
  if (columns.length) db.exec(`
    INSERT INTO shop_categories(owner,name) SELECT owner,name FROM previous_shop_categories;
    DROP TABLE previous_shop_categories;
  `);
  db.exec(`INSERT INTO shop_categories(owner,name)
    SELECT DISTINCT owner,json_extract(item,'$.category') FROM listings WHERE json_type(item,'$.category')='text'
    ON CONFLICT(owner,name) DO NOTHING`);
}

export function catalog(db: DatabaseSync) {
  function transaction<T>(callback: () => T, begin = "BEGIN IMMEDIATE"): T {
    db.exec(begin);
    try {
      const result = callback();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS published_shops(owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS shop_appearance(
        owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE,
        background TEXT NOT NULL, headline TEXT, accent TEXT,
        presentation TEXT CHECK(presentation IS NULL OR json_valid(presentation)), appearance_revision TEXT
      );
      CREATE TABLE IF NOT EXISTS shop_images(
        owner TEXT NOT NULL REFERENCES shop_appearance(owner) ON DELETE CASCADE,
        slot TEXT NOT NULL CHECK(slot IN ('cover','logo')),
        photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL,
        PRIMARY KEY(owner,slot)
      );
      CREATE TABLE IF NOT EXISTS listings(
        id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
        item TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, draft INTEGER NOT NULL DEFAULT 0,
        photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL, edit_version INTEGER
      );
      CREATE INDEX IF NOT EXISTS by_owner ON listings(owner,archived);
      CREATE TABLE IF NOT EXISTS listing_images(
        listingId TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        photoId TEXT PRIMARY KEY, photo BLOB NOT NULL
      );
      CREATE INDEX IF NOT EXISTS listing_images_by_listing ON listing_images(listingId);
      CREATE TABLE IF NOT EXISTS shop_settings(
        owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE,
        description TEXT NOT NULL, deliveryInfo TEXT NOT NULL,
        whatsappPhone TEXT NOT NULL, telegramUsername TEXT NOT NULL
      );
    `);
    const appearanceColumns = new Set(db.prepare("PRAGMA table_info(shop_appearance)").all().map(row => row.name));
    if (!appearanceColumns.has("headline")) db.exec("ALTER TABLE shop_appearance ADD COLUMN headline TEXT");
    if (!appearanceColumns.has("accent")) db.exec("ALTER TABLE shop_appearance ADD COLUMN accent TEXT");
    if (!appearanceColumns.has("presentation")) {
      db.exec("ALTER TABLE shop_appearance ADD COLUMN presentation TEXT CHECK(presentation IS NULL OR json_valid(presentation))");
    }
    if (!appearanceColumns.has("appearance_revision")) db.exec("ALTER TABLE shop_appearance ADD COLUMN appearance_revision TEXT");
    const listingFields = new Set(db.prepare("PRAGMA table_info(listings)").all().map(row => row.name));
    if (!listingFields.has("draft")) db.exec("ALTER TABLE listings ADD COLUMN draft INTEGER NOT NULL DEFAULT 0");
    if (!listingFields.has("edit_version")) db.exec("ALTER TABLE listings ADD COLUMN edit_version INTEGER");
    // Older writers also update item when saving only the gallery.
    db.exec(`CREATE TRIGGER IF NOT EXISTS bump_listing_edit_version AFTER UPDATE OF item,archived,draft,photoId ON listings
      BEGIN
        UPDATE listings SET edit_version=coalesce(OLD.edit_version,0)+1 WHERE id=NEW.id;
      END`);
    migrateCategories(db);
    migrateCategoryOrder();
  });

  function published(owner: string) {
    return !!db.prepare("SELECT 1 FROM published_shops WHERE owner=?").get(owner);
  }

  function hasVisibleListings(owner: string) {
    return !!db.prepare(`SELECT 1 FROM listings WHERE owner=? AND ${visible} LIMIT 1`).get(owner);
  }

  function hideEmptyShop(owner: string) {
    if (!hasVisibleListings(owner)) db.prepare("DELETE FROM published_shops WHERE owner=?").run(owner);
  }

  function readAppearance(owner: string) {
    const rows = db.prepare(`SELECT background,headline,accent,presentation,appearance_revision,slot,photoId FROM shop_appearance
      LEFT JOIN shop_images USING(owner) WHERE owner=?`).all(owner);
    const first = rows[0];
    const style: Appearance = { background: String(first?.background ?? "#191b18") };
    const accent = first?.accent;
    if (accent === "coral" || accent === "olive") style.accent = accent;
    if (typeof first?.headline === "string") style.headline = first.headline;
    const presentation = readPresentation(first?.presentation);
    if (presentation) style.presentation = presentation;
    for (const { slot, photoId } of rows) {
      if ((slot === "cover" || slot === "logo") && typeof photoId === "string") style[slot] = photoUrl(photoId);
    }
    const version = typeof first?.appearance_revision === "string" ? first.appearance_revision : null;
    return { style, version };
  }

  function appearance(owner: string) {
    return readAppearance(owner).style;
  }

  function unpin(owner: string, id: string) {
    const row = db.prepare("SELECT presentation FROM shop_appearance WHERE owner=?").get(owner);
    const presentation = readPresentation(row?.presentation);
    if (!presentation?.featured.includes(id)) return;
    presentation.featured = presentation.featured.filter(featuredId => featuredId !== id);
    db.prepare("UPDATE shop_appearance SET presentation=?,appearance_revision=? WHERE owner=?")
      .run(JSON.stringify(presentation), randomUUID(), owner);
  }

  function hideListing(owner: string, id: string) {
    unpin(owner, id);
    hideEmptyShop(owner);
  }

  function saveAppearance(
    owner: string, background: string, images: ImageChanges, headline?: string, accent?: string, expected?: string,
    patch?: Partial<StorePresentation>,
  ) {
    if (headline !== undefined && headline.length > 40) return "Заголовок обложки не должен превышать 40 символов.";
    if (!hex.test(background)) return "Укажите цвет фона в формате #RRGGBB.";
    if (accent !== undefined && accent !== "coral" && accent !== "olive") return "Выберите акцент витрины.";
    const requested = patch === undefined ? undefined : presentationPatch(patch);
    if (patch !== undefined && (!requested || requested.featured?.some(id => typeof id !== "string"))) {
      return "Проверьте параметры оформления витрины.";
    }

    return transaction(() => {
      if (requested?.featured?.length) {
        const find = db.prepare(`SELECT 1 FROM listings WHERE owner=? AND id=? AND ${visible}`);
        if (requested.featured.some(id => !find.get(owner, id))) return staleFeatured;
      }
      const { style, version } = readAppearance(owner);
      if (expected !== undefined && expected !== designRevision(owner, style, version)) return staleShop;
      const nextPresentation = requested && Object.keys(requested).length
        ? { ...defaultPresentation, ...style.presentation, ...requested } : style.presentation;
      const json = nextPresentation ? JSON.stringify(nextPresentation) : null;
      const text = headline?.trim();
      const imageChanged = (["cover", "logo"] as const).some(slot =>
        images[slot] != null || (images[slot] === null && style[slot] !== undefined));
      const changed = background !== style.background || (text !== undefined && text !== style.headline) ||
        (accent !== undefined && accent !== style.accent) || imageChanged || json !== (style.presentation ? JSON.stringify(style.presentation) : null);
      db.prepare(`INSERT INTO shop_appearance(owner,background,headline,accent,presentation,appearance_revision) VALUES(?,?,?,?,?,?)
        ON CONFLICT(owner) DO UPDATE SET background=excluded.background,
          headline=coalesce(excluded.headline,shop_appearance.headline),
          accent=coalesce(excluded.accent,shop_appearance.accent),
          presentation=excluded.presentation, appearance_revision=excluded.appearance_revision`)
        .run(owner, background, text ?? null, accent ?? null, json, changed ? randomUUID() : version);
      for (const slot of ["cover", "logo"] as const) {
        const image = images[slot];
        if (image === undefined) continue;
        if (image === null) db.prepare("DELETE FROM shop_images WHERE owner=? AND slot=?").run(owner, slot);
        else db.prepare(`INSERT INTO shop_images(owner,slot,photoId,photo) VALUES(?,?,?,?)
          ON CONFLICT(owner,slot) DO UPDATE SET photoId=excluded.photoId,photo=excluded.photo`)
          .run(owner, slot, randomUUID(), image);
      }
    });
  }

  function list(owner: string, includeHidden = false, forEditor = false): Listing[] {
    return db.prepare(`SELECT ${listingColumns}
      FROM listings WHERE owner=? AND ((${visible}) OR ?=1) ORDER BY rowid DESC`)
      .all(owner, Number(includeHidden)).map(row => {
        const { automaticPrice, ...item }: StoredProduct = JSON.parse(String(row.item));
        const gallery: string[] = JSON.parse(String(row.gallery));
        return {
          ...item,
          ...(forEditor && { revision: revision(row) }),
          ...(forEditor && automaticPrice === true && { automaticPrice }),
          ...(gallery.length ? { gallery: gallery.map(photoUrl) } : {}),
          archived: !!row.archived,
          draft: !!row.draft,
        };
      });
  }

  function save(owner: string, form: FormData, photo?: Uint8Array, gallery: readonly Uint8Array[] = []) {
    const field = (key: string) => String(form.get(key) ?? "").trim();
    const id = field("id");
    const title = field("title"), category = field("category"), description = field("description");
    const originalCategory = form.get("originalCategory");
    const selectedExistingCategory = form.get("existingCategory") === "true";
    const categoryMode = form.get("categoryMode");
    if (!title || title.length > 100 || !validCategory(category) || description.length > 1500) {
      return "Проверьте название, категорию и описание. Категория «Все» зарезервирована.";
    }
    const manualPrice = parsePrice(field("price"));
    const productMode = form.get("productMode");
    const automaticPrice = (productMode === "options" || productMode === "clothing") &&
      form.get("price") === "" && form.getAll("price").length === 1;
    const missingPrice = "Укажите цену в рублях, например 2500.";
    if (manualPrice === undefined && !automaticPrice) return missingPrice;
    const draft = form.get("draft");
    if (draft !== null && draft !== "true" && draft !== "false") return "Укажите статус товара.";
    const removeGallery = new Set(form.getAll("removeGallery"));
    const replaceGallery = form.getAll("replaceGallery");
    if (replaceGallery.length && replaceGallery.length !== gallery.length) return "Проверьте список заменяемых фото.";

    return transaction(() => {
      const previous = id ? db.prepare(`SELECT ${listingColumns} FROM listings WHERE owner=? AND id=?`).get(owner, id) : undefined;
      if (id && !previous) return "Товар не найден.";
      const available = categoryRefs(owner);
      const selected = available.find(ref => ref.name === category);
      const matching = selected ?? available.find(ref => ref.name.toLowerCase() === category.toLowerCase());
      if ((categoryMode === "existing" && (!selected || selected.revision !== form.get("categoryRevision"))) ||
          (categoryMode === "create" && matching)) return staleCategory;
      if (previous && (form.has("productMode") || form.has("revision")) && form.get("revision") !== revision(previous)) {
        return staleProduct;
      }
      const old: Product | undefined = previous && JSON.parse(String(previous.item));
      if (!photo && !old) return "Добавьте фото товара.";

      if ((old && originalCategory !== null && old.category !== originalCategory) ||
          (selectedExistingCategory && !selected)) {
        return "Категория изменилась. Обновите страницу и заново откройте редактор товара.";
      }
      const categoryName = matching?.name ?? category;

      const data = productData(form, old);
      if (typeof data === "string") return data;
      let priceKopecks = manualPrice;
      if (priceKopecks === undefined) {
        const prices = data.variants.map(variant => variant.priceKopecks ?? 0);
        if (!prices.length || prices.some(price => !Number.isSafeInteger(price) || price <= 0)) return missingPrice;
        priceKopecks = Math.min(...prices);
      }

      const previousGallery: string[] = previous ? JSON.parse(String(previous.gallery)) : [];
      const removed = previousGallery.filter(photo => removeGallery.has(photoUrl(photo)));
      if (removed.length !== removeGallery.size) return "Дополнительное фото не найдено у этого товара.";
      const availablePhotos = new Map(previousGallery.map(photo => [photoUrl(photo), photo]));
      const replacements = new Map<number, string>();
      for (const [index, url] of replaceGallery.entries()) {
        if (url === "") continue;
        if (typeof url !== "string" || removeGallery.has(url)) return "Проверьте список заменяемых фото.";
        const previousId = availablePhotos.get(url);
        if (!previousId) return "Дополнительное фото не найдено у этого товара.";
        availablePhotos.delete(url);
        replacements.set(index, previousId);
      }
      if (previousGallery.length - removed.length + gallery.length - replacements.size > 4) {
        return "Добавьте не более четырёх дополнительных фото.";
      }

      const photoId = photo ? randomUUID() : null;
      const item: StoredProduct = {
        id: id || randomUUID(), title, category: categoryName, description, priceKopecks, ...data,
        tone: "#eae7df", sku: old?.sku ?? randomUUID().slice(0, 8), image: photoId ? photoUrl(photoId) : old?.image,
        ...(automaticPrice && { automaticPrice: true as const }),
      };
      const json = JSON.stringify(item);
      const isDraft = draft === null ? Number(previous?.draft ?? 0) : Number(draft === "true");
      if (!matching) db.prepare("INSERT INTO shop_categories(owner,name) VALUES(?,?)").run(owner, categoryName);
      if (!id) {
        db.prepare("INSERT INTO listings(id,owner,item,draft,photoId,photo) VALUES(?,?,?,?,?,?)")
          .run(item.id, owner, json, isDraft, photoId, photo!);
      } else if (json !== previous?.item || isDraft !== previous?.draft || photoId !== null || removed.length || gallery.length) {
        db.prepare(`UPDATE listings SET item=?,draft=?,photoId=coalesce(?,photoId),photo=coalesce(?,photo)
          WHERE owner=? AND id=?`).run(json, isDraft, photoId, photo ?? null, owner, id);
      }
      if (removed.length) {
        const remove = db.prepare("DELETE FROM listing_images WHERE listingId=? AND photoId=?");
        for (const removedId of removed) remove.run(item.id, removedId);
      }
      if (gallery.length) {
        const append = db.prepare("INSERT INTO listing_images(listingId,photoId,photo) VALUES(?,?,?)");
        const replace = db.prepare("UPDATE listing_images SET photoId=?,photo=? WHERE listingId=? AND photoId=?");
        for (const [index, image] of gallery.entries()) {
          const previousId = replacements.get(index);
          if (previousId) replace.run(randomUUID(), image, item.id, previousId);
          else append.run(item.id, randomUUID(), image);
        }
      }
      if (isDraft) hideListing(owner, item.id);
    });
  }

  function categoryRefs(owner: string) {
    return db.prepare("SELECT id,name,revision FROM shop_categories WHERE owner=? ORDER BY name").all(owner)
      .map(row => ({ id: String(row.id), name: String(row.name), revision: String(row.revision) }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }

  function categories(owner: string) {
    return categoryRefs(owner).map(ref => ref.name);
  }

  function migrateCategoryOrder() {
    db.exec(`CREATE TABLE IF NOT EXISTS shop_category_order(
      owner TEXT NOT NULL PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE,
      order_json TEXT NOT NULL CHECK(json_valid(order_json) AND json_type(order_json)='array'),
      version TEXT NOT NULL DEFAULT (${newCategoryVersion})
    )`);
    const shops = db.prepare(`SELECT DISTINCT owner FROM shop_categories AS categories
      WHERE NOT EXISTS (SELECT 1 FROM shop_category_order WHERE owner=categories.owner)`).all();
    const insert = db.prepare("INSERT INTO shop_category_order(owner,order_json) VALUES(?,?)");
    for (const shop of shops) {
      const owner = String(shop.owner);
      const products = list(owner);
      const namesByProduct = new Map(products.map(product => [product.id, product.category]));
      const idsByName = new Map(categoryRefs(owner).map(ref => [ref.name, ref.id]));
      const featured = appearance(owner).presentation?.featured ?? [];
      const names = new Set([
        ...featured.flatMap(id => namesByProduct.get(id) ?? []),
        ...products.map(product => product.category),
        ...idsByName.keys(),
      ]);
      insert.run(owner, JSON.stringify([...names].flatMap(name => idsByName.get(name) ?? [])));
    }

    // Both product saves and the previous application can write shop_categories.
    // Track those changes in the same transaction, including changes later undone.
    db.exec(`
      CREATE TRIGGER IF NOT EXISTS append_shop_category AFTER INSERT ON shop_categories BEGIN
        INSERT INTO shop_category_order(owner,order_json) VALUES(NEW.owner,json_array(NEW.id))
        ON CONFLICT(owner) DO UPDATE SET
          order_json=json_insert(shop_category_order.order_json,'$[#]',NEW.id), version=${newCategoryVersion};
      END;
      CREATE TRIGGER IF NOT EXISTS remove_shop_category AFTER DELETE ON shop_categories BEGIN
        UPDATE shop_category_order SET
          order_json=(SELECT json_group_array(value ORDER BY key) FROM json_each(order_json) WHERE value<>OLD.id),
          version=${newCategoryVersion} WHERE owner=OLD.owner;
      END;
      CREATE TRIGGER IF NOT EXISTS rename_shop_category AFTER UPDATE OF name ON shop_categories WHEN OLD.name<>NEW.name BEGIN
        UPDATE shop_category_order SET version=${newCategoryVersion} WHERE owner=NEW.owner;
      END;
    `);
  }

  function readCategoryOrder(owner: string): { ids: string[]; revision: string } {
    const row = db.prepare("SELECT order_json,version FROM shop_category_order WHERE owner=?").get(owner);
    return {
      ids: row ? JSON.parse(String(row.order_json)) : [],
      revision: shopRevision(owner, "categoryOrder", [row?.version ?? null]),
    };
  }

  function changeListing(owner: string, id: string, expected: string | undefined, change: () => string | undefined) {
    return transaction(() => {
      if (expected !== undefined) {
        const row = db.prepare(`SELECT ${listingColumns} FROM listings WHERE owner=? AND id=?`).get(owner, id);
        if (!row || revision(row) !== expected) return staleProduct;
      }
      return change();
    });
  }

  function saveCategory(owner: string, old: string, name: string, expected?: string) {
    const next = name.trim();
    if ((!old && !next) || (next && !validCategory(next))) return { error: "Укажите название категории до 48 символов. Название «Все» зарезервировано.", status: 400 };
    return transaction(() => {
      const existing = categoryRefs(owner);
      const current = old ? existing.find(ref => ref.name === old) : undefined;
      if (old && !current) {
        // Capture the absence in this transaction. A later snapshot may
        // already contain a different category with the same name.
        return { error: "Категория не найдена.", status: 404, catalog: readEditor(owner) };
      }
      if (current && expected !== undefined && expected !== current.revision) {
        return { error: staleCategory, status: 409, catalog: readEditor(owner) };
      }
      if (old && old === next) return;
      if (next && existing.some(ref => ref.name !== old && ref.name.toLowerCase() === next.toLowerCase())) {
        return { error: "Категория с таким названием уже есть.", status: 409, catalog: readEditor(owner) };
      }
      if (!next && db.prepare("SELECT 1 FROM listings WHERE owner=? AND json_extract(item,'$.category')=? LIMIT 1").get(owner, old)) {
        return { error: "Переместите товары из этой категории перед удалением.", status: 409, catalog: readEditor(owner) };
      }
      if (!next) {
        db.prepare("DELETE FROM shop_categories WHERE owner=? AND name=?").run(owner, old);
      } else if (!old) {
        db.prepare("INSERT INTO shop_categories(owner,name) VALUES(?,?)").run(owner, next);
      } else {
        db.prepare(`UPDATE shop_categories SET name=?,revision=${newCategoryVersion} WHERE owner=? AND name=?`)
          .run(next, owner, old);
        db.prepare(`UPDATE listings SET item=json_set(item,'$.category',?)
          WHERE owner=? AND json_extract(item,'$.category')=?`).run(next, owner, old);
      }
    });
  }

  function saveCategoryOrder(owner: string, ids: string[], expected: string) {
    return transaction(() => {
      if (!db.prepare("SELECT 1 FROM sellers WHERE name=?").get(owner)) {
        return { error: "Магазин не найден.", status: 400 as const };
      }
      const current = readCategoryOrder(owner);
      if (expected !== current.revision) {
        return { error: staleCategoryOrder, status: 409 as const, catalog: readEditor(owner) };
      }
      const refs = categoryRefs(owner);
      const requested = new Set(ids);
      if (ids.length !== refs.length || requested.size !== ids.length || refs.some(ref => !requested.has(ref.id))) {
        return { error: "Укажите все категории магазина по одному разу.", status: 400 as const };
      }
      if (ids.length === current.ids.length && ids.every((id, index) => id === current.ids[index])) return;
      db.prepare(`UPDATE shop_category_order SET order_json=?,version=${newCategoryVersion} WHERE owner=?`)
        .run(JSON.stringify(ids), owner);
    });
  }

  function moveCategory(owner: string, { items, destination }: CategoryMove) {
    if (items.length < 1 || items.length > MAX_CATEGORY_MOVE || new Set(items.map(item => item.id)).size !== items.length) {
      return { status: 400 as const, error: `Выберите от 1 до ${MAX_CATEGORY_MOVE} разных товаров.` };
    }

    return transaction(() => {
      const conflict = (error: string) => ({ status: 409 as const, error, catalog: readEditor(owner) });
      const find = db.prepare(`SELECT ${listingColumns}, json_extract(item,'$.category') AS category
        FROM listings WHERE owner=? AND id=?`);
      const selection = [];
      for (const item of items) {
        const row = find.get(owner, item.id);
        if (!row || revision(row) !== item.revision) {
          return conflict("Один из выбранных товаров изменился или недоступен. Проверьте список перед переносом.");
        }
        selection.push({ id: item.id, category: row.category });
      }

      const refs = categoryRefs(owner);
      let name: string;
      if (destination.kind === "existing") {
        const ref = refs.find(ref => ref.id === destination.id);
        if (!ref || ref.revision !== destination.revision) return conflict(staleCategory);
        if (isReservedCategory(ref.name)) return { status: 400 as const, error: "Выберите другую категорию." };
        name = ref.name;
      } else {
        name = validMoveText(destination.name) ? destination.name.trim() : "";
        if (!validCategory(name)) {
          return { status: 400 as const, error: "Укажите название категории до 48 символов. Название «Все» зарезервировано." };
        }
        if (destination.categoryOrderRevision !== readCategoryOrder(owner).revision) return conflict(staleCategoryOrder);
        if (refs.some(ref => ref.name.toLowerCase() === name.toLowerCase())) {
          return conflict("Категория с таким названием уже есть.");
        }
      }

      const moving = selection.filter(item => item.category !== name);
      if (!moving.length) return { status: 400 as const, error: "Выбранные товары уже в этой категории." };
      if (destination.kind === "create") db.prepare("INSERT INTO shop_categories(owner,name) VALUES(?,?)").run(owner, name);
      const update = db.prepare("UPDATE listings SET item=json_set(item,'$.category',?) WHERE owner=? AND id=?");
      for (const item of moving) update.run(name, owner, item.id);

      const catalog = readEditor(owner);
      const movedTo = catalog.categoryRefs.find(ref => ref.name === name);
      if (!movedTo) throw new Error("Целевая категория отсутствует после переноса товаров.");
      return { status: 200 as const, catalog, movedTo, movedCount: moving.length };
    });
  }

  function settings(owner: string): ShopSettings {
    const row = db.prepare("SELECT description,deliveryInfo,whatsappPhone,telegramUsername FROM shop_settings WHERE owner=?").get(owner);
    return {
      description: String(row?.description ?? ""),
      deliveryInfo: String(row?.deliveryInfo ?? ""),
      whatsappPhone: String(row?.whatsappPhone ?? ""),
      telegramUsername: String(row?.telegramUsername ?? ""),
    };
  }

  function saveSettings(owner: string, input: ShopSettings, expected?: string) {
    const values = normalizeSettings(input);
    if (typeof values === "string") return values;
    return transaction(() => {
      if (expected !== undefined && expected !== infoRevision(owner, settings(owner))) return staleShop;
      db.prepare(`INSERT INTO shop_settings(owner,description,deliveryInfo,whatsappPhone,telegramUsername) VALUES(?,?,?,?,?)
        ON CONFLICT(owner) DO UPDATE SET description=excluded.description,deliveryInfo=excluded.deliveryInfo,
          whatsappPhone=excluded.whatsappPhone,telegramUsername=excluded.telegramUsername`)
        .run(owner, values.description, values.deliveryInfo, values.whatsappPhone, values.telegramUsername);
    });
  }

  // Read values and the versions shown in the seller UI from the same
  // transaction. No editor metadata is included in a public shop or order.
  function readEditor(owner: string) {
    const items = list(owner, true, true);
    const open = published(owner);
    const { style: design, version } = readAppearance(owner);
    const info = settings(owner);
    const appearanceToken = designRevision(owner, design, version);
    const settingsToken = infoRevision(owner, info);
    const ready = items.filter(item => !item.draft && !item.archived);
    const order = readCategoryOrder(owner);
    const revisions = {
      appearance: appearanceToken,
      settings: settingsToken,
      categoryOrder: order.revision,
      publish: shopRevision(owner, "publish", [open, appearanceToken, settingsToken, order.revision, ready.map(item => item.revision)]),
    };
    const refs = categoryRefs(owner);
    return {
      items, published: open, appearance: design, settings: info,
      categories: refs.map(ref => ref.name), categoryRefs: refs, categoryOrderIds: order.ids, revisions,
    };
  }

  function findPhoto(id: string, viewer: string | undefined, projection: "image.photo" | "1") {
    const listingAccess = `(owner=:viewer OR (${visible} AND owner IN (SELECT owner FROM published_shops)))`;
    return db.prepare(`SELECT ${projection} AS value FROM listings AS image WHERE photoId=:id AND ${listingAccess}
      UNION ALL
      SELECT ${projection} FROM listing_images AS image JOIN listings ON listings.id=image.listingId
        WHERE image.photoId=:id AND ${listingAccess}
      UNION ALL
      SELECT ${projection} FROM shop_images AS image JOIN shop_appearance USING(owner) WHERE photoId=:id AND
        (owner=:viewer OR (owner IN (SELECT owner FROM published_shops) AND
          (slot='logo' OR json_extract(presentation,'$.coverMode') IS NOT 'hidden')))
      LIMIT 1`).get({ id, viewer: viewer ?? "" });
  }

  return {
    list, published, save, appearance, saveAppearance, categories, saveCategory, saveCategoryOrder, moveCategory, settings, saveSettings,
    editorItems(owner: string) { return list(owner, true, true); },
    editorSnapshot(owner: string) { return transaction(() => readEditor(owner), "BEGIN"); },
    storefrontSnapshot(owner: string, asOwner: boolean) {
      return transaction(() => {
        const open = published(owner);
        if (!open && !asOwner) return;
        const products = list(owner);
        const style = appearance(owner);
        const visibleNames = new Set(products.map(product => product.category));
        const namesById = new Map(categoryRefs(owner).map(ref => [ref.id, ref.name]));
        const categoryOrder = readCategoryOrder(owner).ids.flatMap(id => {
          const name = namesById.get(id);
          return name && visibleNames.has(name) && !isReservedCategory(name) ? [name] : [];
        });
        if (style.presentation) {
          const visibleIds = new Set(products.map(product => product.id));
          style.presentation.featured = style.presentation.featured.filter(id => visibleIds.has(id));
          if (style.presentation.coverMode === "hidden") {
            delete style.cover;
            delete style.headline;
          }
        }
        return { published: open, products, appearance: style, settings: settings(owner), categoryOrder };
      }, "BEGIN");
    },
    checkoutSnapshot(owner: string) {
      return transaction(() => published(owner) ? { products: list(owner), settings: settings(owner) } : undefined, "BEGIN");
    },
    publish(owner: string, on: boolean, expected?: string) {
      return transaction(() => {
        if (on && expected !== undefined && expected !== readEditor(owner).revisions.publish) return stalePublication;
        if (on && !hasVisibleListings(owner)) return "Сначала добавьте товар или снимите статус черновика.";
        db.prepare(on ? "INSERT OR IGNORE INTO published_shops VALUES(?)" : "DELETE FROM published_shops WHERE owner=?").run(owner);
      });
    },
    setDraft(owner: string, id: string, draft: boolean, expected?: string) {
      return changeListing(owner, id, expected, () => {
        const updated = db.prepare("UPDATE listings SET draft=:value WHERE owner=:owner AND id=:id AND archived=0 AND draft<>:value")
          .run({ value: Number(draft), owner, id });
        if (!updated.changes && !db.prepare("SELECT 1 FROM listings WHERE owner=? AND id=? AND archived=0").get(owner, id)) {
          return "Товар не найден в каталоге.";
        }
        if (draft) hideListing(owner, id);
      });
    },
    setStock(owner: string, id: string, inStock: boolean, expected?: string) {
      return changeListing(owner, id, expected, () => {
        const row = db.prepare("SELECT item FROM listings WHERE owner=? AND id=? AND archived=0").get(owner, id);
        if (!row) return "Товар не найден в каталоге.";
        const item: StoredProduct = JSON.parse(String(row.item));
        if (item.variants.every(variant => variant.inStock === inStock)) return;
        item.variants = item.variants.map(variant => ({ ...variant, inStock }));
        db.prepare("UPDATE listings SET item=? WHERE owner=? AND id=?").run(JSON.stringify(item), owner, id);
      });
    },
    duplicate(owner: string, id: string, expected?: string) {
      return changeListing(owner, id, expected, () => {
        const row = db.prepare("SELECT item FROM listings WHERE owner=? AND id=?").get(owner, id);
        if (!row) return "Товар не найден.";

        const source: StoredProduct = JSON.parse(String(row.item));
        const copyId = randomUUID();
        const photoId = randomUUID();
        const suffix = " · копия";
        const title = source.title.slice(0, 100 - suffix.length).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + suffix;
        const copy: StoredProduct = {
          ...source, id: copyId, sku: copyId.slice(0, 8), title,
          image: photoUrl(photoId), ...copySelection(source),
        };
        db.prepare(`INSERT INTO listings(id,owner,item,draft,photoId,photo)
          SELECT ?,owner,?,1,?,photo FROM listings WHERE owner=? AND id=?`)
          .run(copyId, JSON.stringify(copy), photoId, owner, id);

        const gallery = db.prepare("SELECT photoId FROM listing_images WHERE listingId=? ORDER BY rowid").all(id);
        const copyPhoto = db.prepare(`INSERT INTO listing_images(listingId,photoId,photo)
          SELECT ?,?,photo FROM listing_images WHERE listingId=? AND photoId=?`);
        for (const photo of gallery) copyPhoto.run(copyId, randomUUID(), id, String(photo.photoId));
      });
    },
    archive(owner: string, id: string, on: boolean, expected?: string) {
      return changeListing(owner, id, expected, () => {
        const updated = db.prepare("UPDATE listings SET archived=:value WHERE owner=:owner AND id=:id AND archived<>:value")
          .run({ value: Number(on), owner, id });
        if (!updated.changes && !db.prepare("SELECT 1 FROM listings WHERE owner=? AND id=?").get(owner, id)) return "Товар не найден.";
        if (on) hideListing(owner, id);
      });
    },
    deleteArchived(owner: string, id: string, expected?: string) {
      return changeListing(owner, id, expected, () => {
        if (!db.prepare("DELETE FROM listings WHERE owner=? AND id=? AND archived=1").run(owner, id).changes) {
          return "Товар не найден в архиве.";
        }
        unpin(owner, id);
      });
    },
    photo(id: string, viewer?: string) {
      return findPhoto(id, viewer, "image.photo")?.value as Uint8Array | undefined;
    },
    canViewPhoto(id: string, viewer?: string) {
      return findPhoto(id, viewer, "1") !== undefined;
    },
  };
}
