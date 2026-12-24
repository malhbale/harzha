import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { openStore } from "../src/entities/seller/store.ts";
import { readCatalogForm, readGallery } from "../app/api/catalog/upload.ts";

const shop = "shop_one";
const other = "shop_two";
const image = new Uint8Array([1, 2]);
const photoId = (url: string) => url.split("/").at(-1)!;
const blankSettings = { description: "", deliveryInfo: "", whatsappPhone: "", telegramUsername: "" };

function product(fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    title: "Рубашка из льна", category: "Рубашки", price: "2300,50", color: "Оливковый", size: "S", stock: "0", ...fields,
  })) form.set(key, value);
  return form;
}

function freshStore() {
  const store = openStore(":memory:");
  assert.ok(store.ensureOwner(shop, "owner-a"));
  assert.ok(store.ensureOwner(other, "owner-b"));
  return store;
}

test("catalog migration preserves live listings, photos and implicit categories", t => {
  const dir = mkdtempSync(join(tmpdir(), "harzha-catalog-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "legacy.sqlite");
  const legacy = new DatabaseSync(path);
  legacy.exec(`
    CREATE TABLE sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL);
    CREATE TABLE published_shops(owner TEXT PRIMARY KEY REFERENCES sellers(name));
    CREATE TABLE shop_appearance(owner TEXT PRIMARY KEY REFERENCES sellers(name), background TEXT NOT NULL);
    CREATE TABLE listings(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sellers(name), item TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0, photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL);
    INSERT INTO sellers VALUES ('shop_one','salt',X'12');
    INSERT INTO published_shops VALUES ('shop_one');
    INSERT INTO shop_appearance VALUES ('shop_one','#aabbcc');
  `);
  const item = { id: "legacy", image: "/api/catalog/old-photo", category: "Шарфы", title: "Старый шарф", variants: [] };
  legacy.prepare("INSERT INTO listings VALUES (?,?,?,?,?,?)").run("legacy", shop, JSON.stringify(item), 0, "old-photo", image);
  legacy.close();

  for (let attempt = 0; attempt < 2; attempt++) {
    const store = openStore(path);
    try {
      const { catalog } = store;
      assert.deepEqual(catalog.checkoutSnapshot(shop), { products: [{ ...item, archived: false, draft: false }], settings: blankSettings });
      assert.deepEqual(catalog.photo("old-photo"), image);
      assert.deepEqual(catalog.categories(shop), ["Шарфы"]);
      assert.deepEqual(catalog.appearance(shop), { background: "#aabbcc" });
    } finally {
      store.close();
    }
  }
});

test("drafts and archives restrict main and gallery photos and keep publication consistent", t => {
  const store = freshStore();
  t.after(() => store.close());
  const { catalog } = store;
  const draft = product({ draft: "true", swatch: "#819160" });
  assert.equal(catalog.save(shop, draft, image, [image]), undefined);
  const [item] = catalog.list(shop, true);
  assert.equal(item.draft, true);
  assert.ok(item.image);
  assert.ok(item.gallery?.[0]);
  const photos = [photoId(item.image), photoId(item.gallery[0])];

  assert.deepEqual(catalog.list(shop), []);
  assert.ok(catalog.publish(shop, true));
  assert.equal(catalog.checkoutSnapshot(shop), undefined);

  assert.equal(catalog.save(shop, product({ title: "Публичная рубашка" }), image), undefined);
  const [live] = catalog.list(shop);
  assert.equal(catalog.publish(shop, true), undefined);
  assert.deepEqual(catalog.checkoutSnapshot(shop)?.products, [live]);
  for (const id of photos) {
    assert.equal(catalog.photo(id), undefined);
    assert.equal(catalog.photo(id, other), undefined);
    assert.deepEqual(catalog.photo(id, shop), image);
  }

  assert.equal(catalog.save(shop, product({ id: item.id }), undefined), undefined);
  const retained = catalog.list(shop, true).find(row => row.id === item.id)!;
  assert.equal(retained.draft, true);
  assert.equal(retained.variants[0].swatch, "#819160");
  assert.equal(retained.variants[0].id, item.variants[0].id);
  assert.equal(catalog.save(shop, product({ id: item.id, draft: "false", swatch: "" })), undefined);
  assert.equal(catalog.list(shop).find(row => row.id === item.id)?.variants[0].swatch, undefined);
  for (const id of photos) assert.deepEqual(catalog.photo(id), image);

  assert.equal(catalog.archive(shop, item.id, true), undefined);
  assert.equal(catalog.published(shop), true);
  for (const id of photos) {
    assert.equal(catalog.photo(id), undefined);
    assert.deepEqual(catalog.photo(id, shop), image);
  }

  assert.equal(catalog.save(shop, product({ id: live.id, draft: "true" })), undefined);
  assert.equal(catalog.published(shop), false);
  assert.equal(catalog.checkoutSnapshot(shop), undefined);
  assert.equal(catalog.deleteArchived(shop, item.id), undefined);
  for (const id of photos) assert.equal(catalog.photo(id, shop), undefined);
});

test("gallery edits retain untouched images in order and reject invalid removals atomically", t => {
  const store = freshStore();
  t.after(() => store.close());
  const { catalog } = store;
  assert.equal(catalog.save(shop, product(), image, [image, image, image, image]), undefined);
  assert.equal(catalog.save(other, product(), image, [image]), undefined);
  const [item] = catalog.list(shop);
  const [unowned] = catalog.list(other);
  const gallery = item.gallery!;
  const form = product({ id: item.id, title: "Новое название", removeGallery: unowned.gallery![0] });
  assert.ok(catalog.save(shop, form, new Uint8Array([4]), [image]));
  assert.deepEqual(catalog.list(shop), [item]);
  assert.ok(catalog.save(shop, product({ id: item.id, removeGallery: item.image! })));
  assert.ok(catalog.save(shop, product({ id: item.id }), undefined, [image]));
  assert.ok(catalog.save(shop, product({ id: item.id, swatch: "green" })));
  assert.ok(catalog.save(shop, product({ id: item.id, draft: "yes" })));
  assert.deepEqual(catalog.list(shop), [item]);

  form.set("removeGallery", gallery[1]);
  assert.equal(catalog.save(shop, form, undefined, [new Uint8Array([4])]), undefined);
  const [updated] = catalog.list(shop);
  assert.equal(updated.title, "Новое название");
  assert.equal(updated.image, item.image);
  assert.deepEqual(updated.gallery!.slice(0, -1), [gallery[0], gallery[2], gallery[3]]);
  assert.equal(catalog.photo(photoId(gallery[1]), shop), undefined);
  assert.deepEqual(catalog.photo(photoId(updated.gallery!.at(-1)!), shop), new Uint8Array([4]));
  assert.deepEqual(catalog.list(other), [unowned]);
});

test("gallery replacements keep their position and only affect photos of the current product", t => {
  const store = freshStore();
  t.after(() => store.close());
  const { catalog } = store;
  assert.equal(catalog.save(shop, product(), image, [image]), undefined);
  const [sameShop] = catalog.list(shop);
  assert.equal(catalog.save(shop, product(), image, [image, image, image]), undefined);
  assert.equal(catalog.save(other, product(), image, [image]), undefined);
  const [item] = catalog.list(shop);
  const [otherShop] = catalog.list(other);
  const [first, second, third] = item.gallery!;
  const update = () => product({ id: item.id, title: "Обновлённая рубашка" });

  for (const foreignUrl of [sameShop.gallery![0], otherShop.gallery![0], item.image!]) {
    const invalid = update();
    invalid.append("replaceGallery", foreignUrl);
    assert.ok(catalog.save(shop, invalid, undefined, [image]));
  }
  const duplicate = update();
  duplicate.append("replaceGallery", first);
  duplicate.append("replaceGallery", first);
  assert.ok(catalog.save(shop, duplicate, undefined, [image, image]));
  const removed = update();
  removed.append("removeGallery", first);
  removed.append("replaceGallery", first);
  assert.ok(catalog.save(shop, removed, undefined, [image]));
  assert.ok(catalog.save(shop, removed));
  assert.deepEqual(catalog.list(shop), [item, sameShop]);
  assert.deepEqual(catalog.list(other), [otherShop]);

  assert.equal(catalog.publish(shop, true), undefined);
  assert.deepEqual(catalog.photo(photoId(first)), image);
  const form = update();
  form.append("replaceGallery", "");
  form.append("replaceGallery", first);
  const additional = new Uint8Array([3]);
  const replacement = new Uint8Array([4]);
  assert.equal(catalog.save(shop, form, undefined, [additional, replacement]), undefined);
  const [updated] = catalog.list(shop);
  const [newFirst, unchangedSecond, unchangedThird, newLast] = updated.gallery!;
  assert.notEqual(newFirst, first);
  assert.deepEqual([unchangedSecond, unchangedThird], [second, third]);
  assert.equal(catalog.photo(photoId(first)), undefined);
  assert.equal(catalog.photo(photoId(first), shop), undefined);
  assert.deepEqual(catalog.photo(photoId(newFirst)), replacement);
  assert.deepEqual(catalog.photo(photoId(newLast)), additional);
});

test("category actions include legacy, draft and archived products within the owning shop", t => {
  const store = freshStore();
  t.after(() => store.close());
  const { catalog } = store;
  assert.equal(catalog.save(shop, product({ draft: "true" }), image), undefined);
  assert.equal(catalog.save(shop, product(), image), undefined);
  assert.equal(catalog.archive(shop, catalog.list(shop)[0].id, true), undefined);
  assert.equal(catalog.save(other, product(), image), undefined);

  assert.deepEqual(catalog.categories(shop), ["Рубашки"]);
  assert.equal(catalog.saveCategory(shop, "", "рубашки")?.status, 409);
  assert.equal(catalog.saveCategory(shop, "Рубашки", "")?.status, 409);
  assert.equal(catalog.saveCategory(shop, "Рубашки", "Лён"), undefined);
  assert.deepEqual(catalog.list(shop, true).map(item => item.category), ["Лён", "Лён"]);
  assert.deepEqual(catalog.categories(other), ["Рубашки"]);

  assert.equal(catalog.saveCategory(shop, "", "  Брюки  "), undefined);
  assert.equal(catalog.saveCategory(shop, "", "все")?.status, 400);
  assert.equal(catalog.saveCategory(shop, "Брюки", "ЛЁН")?.status, 409);
  assert.equal(catalog.saveCategory(shop, "Брюки", "брюки"), undefined);
  assert.deepEqual(catalog.categories(shop), ["брюки", "Лён"]);
  assert.equal(catalog.saveCategory(shop, "брюки", ""), undefined);
  assert.equal(catalog.saveCategory(other, "Лён", "")?.status, 404);
  assert.deepEqual(catalog.categories(shop), ["Лён"]);

  assert.equal(catalog.save(shop, product({ category: "лён" }), image), undefined);
  const [recategorized] = catalog.list(shop);
  assert.equal(recategorized.category, "Лён");
  assert.deepEqual(catalog.categories(shop), ["Лён"]);
  const items = catalog.list(shop, true);
  for (const { id } of items) {
    assert.equal(catalog.archive(shop, id, true), undefined);
    assert.equal(catalog.deleteArchived(shop, id), undefined);
  }
  assert.deepEqual(catalog.categories(shop), ["Лён"]);
});

test("stale product editors cannot recreate a renamed or deleted category", t => {
  const store = freshStore();
  t.after(() => store.close());
  const { catalog } = store;
  assert.equal(catalog.save(shop, product(), image), undefined);
  const [original] = catalog.list(shop);
  const staleEdit = product({ id: original.id, originalCategory: original.category, title: "Устаревшая правка" });
  assert.equal(catalog.saveCategory(shop, original.category, "Лён"), undefined);
  assert.match(catalog.save(shop, staleEdit) ?? "", /Обновите страницу и заново откройте редактор товара/);
  assert.deepEqual(catalog.list(shop), [{ ...original, category: "Лён" }]);
  assert.deepEqual(catalog.categories(shop), ["Лён"]);

  assert.equal(catalog.saveCategory(shop, "", "Брюки"), undefined);
  const staleSelection = product({ category: "Брюки", existingCategory: "true" });
  assert.equal(catalog.saveCategory(shop, "Брюки", ""), undefined);
  assert.match(catalog.save(shop, staleSelection, image) ?? "", /Обновите страницу и заново откройте редактор товара/);
  assert.deepEqual(catalog.categories(shop), ["Лён"]);
  assert.equal(catalog.list(shop).length, 1);

  const reopened = product({ id: original.id, originalCategory: "Лён", category: "Лён", existingCategory: "true" });
  assert.equal(catalog.save(shop, reopened), undefined);
  assert.equal(catalog.save(shop, product({ category: "Брюки" }), image), undefined);
  assert.deepEqual(catalog.categories(shop), ["Брюки", "Лён"]);
});

test("shop settings and accent are optional, normalized and isolated by owner", t => {
  const store = freshStore();
  t.after(() => store.close());
  const { catalog } = store;
  assert.deepEqual(catalog.settings(shop), blankSettings);
  assert.equal(catalog.saveSettings(shop, {
    description: "  Одежда из льна  ", deliveryInfo: "Доставка по России\nСамовывоз", whatsappPhone: "+7 (900) 000-00-01",
    telegramUsername: "https://t.me/Shop_One",
  }), undefined);
  const saved = catalog.settings(shop);
  assert.deepEqual(saved, {
    description: "Одежда из льна", deliveryInfo: "Доставка по России\nСамовывоз",
    whatsappPhone: "79000000001", telegramUsername: "shop_one",
  });
  assert.deepEqual(catalog.settings(other), blankSettings);
  for (const patch of [
    { description: "a".repeat(301) },
    { deliveryInfo: "a".repeat(1001) },
    { whatsappPhone: "https://wa.me/79000000001" },
    { telegramUsername: "t.me/shop_one?query=1" },
  ]) assert.equal(typeof catalog.saveSettings(shop, { ...saved, ...patch }), "string");
  assert.deepEqual(catalog.settings(shop), saved);

  assert.equal(catalog.saveAppearance(shop, "#aabbcc", {}, "Лето", "olive"), undefined);
  assert.equal(catalog.saveAppearance(shop, "#112233", {}), undefined);
  assert.deepEqual(catalog.appearance(shop), { background: "#112233", accent: "olive", headline: "Лето" });
  assert.equal(catalog.appearance(other).accent, undefined);
  assert.ok(catalog.saveAppearance(shop, "#ffffff", {}, undefined, "green"));
  assert.equal(catalog.appearance(shop).background, "#112233");
  assert.equal(catalog.saveAppearance(shop, "#112233", {}, undefined, "coral"), undefined);
  assert.equal(catalog.appearance(shop).accent, "coral");

  assert.equal(catalog.save(shop, product(), image), undefined);
  assert.equal(catalog.publish(shop, true), undefined);
  assert.deepEqual(catalog.checkoutSnapshot(shop)?.settings, saved);
  assert.equal(catalog.saveSettings(shop, blankSettings), undefined);
  assert.deepEqual(catalog.checkoutSnapshot(shop)?.settings, blankSettings);
});

test("gallery uploads convert supported file content and enforce the total limit without Content-Length", async () => {
  const png = await sharp({ create: { width: 4, height: 2, channels: 3, background: "#111111" } }).png().toBuffer();
  const data = new FormData();
  for (const name of ["one.png", "two.png"]) data.append("gallery", new File([new Uint8Array(png)], name));
  const images = await readGallery(data);
  assert.ok(Array.isArray(images));
  assert.equal(images.length, 2);
  assert.equal((await sharp(images[0]).metadata()).format, "webp");
  data.append("gallery", new File(["wrong"], "fake.webp", { type: "image/webp" }));
  assert.equal(typeof await readGallery(data), "string");
  data.set("gallery", "not a file");
  assert.equal(typeof await readGallery(data), "string");

  const megabyte = 1024 * 1024;
  const body = new FormData();
  const bytes = new Uint8Array(8 * megabyte);
  body.append("photo", new File([bytes], "main.jpg"));
  body.append("gallery", new File([bytes], "gallery-1.jpg"));
  body.append("gallery", new File([new Uint8Array(megabyte)], "gallery-2.jpg"));
  const request = () => new Request("http://localhost/api/catalog", { method: "POST", body });
  assert.equal(request().headers.get("content-length"), null);
  const atLimit = await readCatalogForm(request());
  assert.ok(atLimit instanceof FormData);
  assert.equal(atLimit.getAll("gallery").length, 2);
  body.append("gallery", new File(["a"], "gallery-3.jpg"));
  assert.match(String(await readCatalogForm(request())), /17 МБ/);
  body.append("gallery", new File([bytes], "gallery-4.jpg"));
  assert.match(String(await readCatalogForm(request())), /17 МБ/);
});
