import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { catalog, staleCategory, staleCategoryOrder, stalePublication } from "../src/entities/seller/catalog.ts";
import { openStore } from "../src/entities/seller/store.ts";

const shop = "books";
const other = "studio";
const photo = new Uint8Array([5, 6]);

function fixture(t: TestContext) {
  const store = openStore(":memory:");
  t.after(() => store.close());
  assert.ok(store.ensureOwner(shop, "41140000-0000-4000-8000-000000000001"));
  assert.ok(store.ensureOwner(other, "41140000-0000-4000-8000-000000000002"));
  return store.catalog;
}

type EditorSnapshot = ReturnType<ReturnType<typeof catalog>["editorSnapshot"]>;

function orderedNames(snapshot: EditorSnapshot) {
  const names = new Map(snapshot.categoryRefs.map(ref => [ref.id, ref.name]));
  return snapshot.categoryOrderIds.map(id => names.get(id));
}

function product(category: string, draft = false) {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    title: "Путеводитель", category, price: "1500,50", productMode: "simple", attributes: "[]", stock: "0", draft: String(draft),
  })) form.set(field, value);
  return form;
}

test("the migration preserves storefront tab order, existing refs and photos across reopening", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL);
    INSERT INTO sellers VALUES ('books','',X''), ('studio','',X'');
    CREATE TABLE shop_categories(
      owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
      name TEXT NOT NULL,
      id TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(4)) || '-0000-4000-8000-000000000000')),
      revision TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16)))),
      PRIMARY KEY(owner,name)
    );
    CREATE TABLE listings(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
      item TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, draft INTEGER NOT NULL DEFAULT 0,
      photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL
    );
    CREATE TABLE shop_appearance(
      owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE,
      background TEXT NOT NULL, headline TEXT, accent TEXT, presentation TEXT, appearance_revision TEXT
    );
    INSERT INTO shop_appearance(owner,background,presentation) VALUES
      ('books','#191b18','{"featured":["sold-out","duplicate","archived"]}');
    CREATE TABLE published_shops(owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE);
    INSERT INTO published_shops VALUES ('books'), ('studio');
  `);
  const addCategory = db.prepare("INSERT INTO shop_categories(owner,name,id) VALUES(?,?,?)");
  const reserved = " ВСЕ ";
  const names = ["Книги", "Игры", "Диски", "Пустая", "Черновики", "Архив", reserved, "Книги"];
  for (const [i, name] of names.entries()) {
    addCategory.run(i === names.length - 1 ? other : shop, name, `41140000-0000-4000-8000-00000000000${i}`);
  }
  const addProduct = db.prepare("INSERT INTO listings(id,owner,item,archived,draft,photoId,photo) VALUES(?,?,?,?,?,?,?)");
  for (const [id, category, owner = shop] of [
    ["sold-out", "Книги"], ["duplicate", "Книги"], ["disks", "Диски"], ["games", "Игры"], ["reserved", reserved],
    ["draft", "Черновики"], ["archived", "Архив"], ["foreign", "Книги", other],
  ]) {
    addProduct.run(id, owner, JSON.stringify({
      id, category, priceKopecks: 150050, image: `/api/catalog/${id}`, variants: [{ id, inStock: id !== "sold-out" }],
    }), Number(id === "archived"), Number(id === "draft"), id, photo);
  }
  const refs = db.prepare("SELECT id,name,revision FROM shop_categories WHERE owner=? ORDER BY name").all(shop);

  const c = catalog(db);
  const current = c.editorSnapshot(shop);
  assert.deepEqual(orderedNames(current), ["Книги", reserved, "Игры", "Диски", "Архив", "Пустая", "Черновики"]);
  assert.deepEqual(current.categoryRefs, refs.map(row => ({ ...row })));
  assert.deepEqual(c.storefrontSnapshot(shop, false)?.categoryOrder, ["Книги", "Игры", "Диски"]);
  assert.deepEqual(c.storefrontSnapshot(other, false)?.categoryOrder, ["Книги"]);
  assert.equal(current.items.find(item => item.id === "sold-out")?.priceKopecks, 150050);
  assert.deepEqual(c.photo("sold-out"), photo);
  assert.equal(c.photo("archived"), undefined);
  assert.deepEqual(c.photo("archived", shop), photo);
  const checkout = c.checkoutSnapshot(shop)!;
  assert.deepEqual(Object.keys(checkout), ["products", "settings"]);
  assert.deepEqual(checkout.products.map(item => item.id), ["reserved", "games", "disks", "duplicate", "sold-out"]);

  const changes = db.prepare("SELECT total_changes() AS count");
  const beforeRead = changes.get();
  const reopened = catalog(db);
  assert.deepEqual(reopened.editorSnapshot(shop), current);
  assert.deepEqual(reopened.storefrontSnapshot(shop, false), c.storefrontSnapshot(shop, false));
  assert.deepEqual(changes.get(), beforeRead);

  const foreign = c.editorSnapshot(other);
  const customIds = current.categoryOrderIds.toReversed();
  assert.equal(c.saveCategoryOrder(shop, customIds, current.revisions.categoryOrder), undefined);
  const custom = catalog(db).editorSnapshot(shop);
  assert.deepEqual(custom.categoryOrderIds, customIds);

  // The earlier app writes categories without knowing about the order table.
  const oldInsert = db.prepare("INSERT OR IGNORE INTO shop_categories(owner,name) VALUES(?,?)");
  oldInsert.run(shop, "Альбомы");
  db.prepare("UPDATE shop_categories SET name=? WHERE owner=? AND name=?").run("Альбом", shop, "Альбомы");
  const oldWriter = c.editorSnapshot(shop);
  assert.deepEqual(orderedNames(oldWriter), [...orderedNames(custom), "Альбом"]);
  oldInsert.run(shop, "Альбом");
  assert.deepEqual(c.editorSnapshot(shop), oldWriter);
  db.prepare("DELETE FROM shop_categories WHERE owner=? AND name=?").run(shop, "Альбом");
  const restored = reopened.editorSnapshot(shop);
  assert.deepEqual(restored.categoryOrderIds, custom.categoryOrderIds);
  assert.notEqual(restored.revisions.categoryOrder, custom.revisions.categoryOrder);
  assert.deepEqual(reopened.editorSnapshot(other), foreign);

  assert.throws(() => db.prepare("INSERT INTO shop_category_order(owner,order_json) VALUES(?,'[]')").run("missing"), /FOREIGN KEY/);
  db.prepare("DELETE FROM sellers WHERE name=?").run(shop);
  assert.equal(db.prepare("SELECT 1 FROM shop_category_order WHERE owner=?").get(shop), undefined);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.deepEqual(c.editorSnapshot(other), foreign);
});

test("saving a full owner permutation is versioned independently of products and pinned items", t => {
  const c = fixture(t);
  const empty = c.editorSnapshot(shop);
  assert.equal(c.saveCategoryOrder(shop, [], empty.revisions.categoryOrder), undefined);
  assert.deepEqual(c.editorSnapshot(shop), empty);

  assert.equal(c.saveCategory(shop, "", "Книги"), undefined);
  assert.equal(c.saveCategory(shop, "", "Альбомы"), undefined);
  assert.equal(c.save(shop, product("Игры"), photo), undefined);
  assert.equal(c.save(shop, product("Книги"), photo), undefined);
  assert.equal(c.save(shop, product("Черновики", true), photo), undefined);
  assert.equal(c.save(other, product("Книги"), photo), undefined);
  const before = c.editorSnapshot(shop);
  const foreign = c.editorSnapshot(other);
  assert.deepEqual(orderedNames(before), ["Книги", "Альбомы", "Игры", "Черновики"]);
  assert.deepEqual(before.categories, ["Альбомы", "Игры", "Книги", "Черновики"]);

  const [first, ...rest] = before.categoryOrderIds;
  const invalidOrders = [rest, [first, first, ...rest.slice(1)], ["malformed", ...rest], [foreign.categoryRefs[0].id, ...rest]];
  for (const ids of invalidOrders) assert.equal(c.saveCategoryOrder(shop, ids, before.revisions.categoryOrder)?.status, 400);
  assert.equal(c.saveCategoryOrder("missing", [], c.editorSnapshot("missing").revisions.categoryOrder)?.status, 400);
  assert.deepEqual(c.editorSnapshot(shop), before);

  const requested = before.categoryOrderIds.toReversed();
  assert.equal(c.saveCategoryOrder(shop, requested, before.revisions.categoryOrder), undefined);
  const after = c.editorSnapshot(shop);
  assert.deepEqual(after.categoryOrderIds, requested);
  assert.deepEqual(after.items, before.items);
  assert.deepEqual(after.categoryRefs, before.categoryRefs);
  assert.notEqual(after.revisions.categoryOrder, before.revisions.categoryOrder);
  assert.equal(c.publish(shop, true, before.revisions.publish), stalePublication);
  assert.equal(c.saveCategoryOrder(shop, requested, after.revisions.categoryOrder), undefined);
  assert.deepEqual(c.editorSnapshot(shop), after);
  assert.deepEqual(c.saveCategoryOrder(shop, ["invalid"], before.revisions.categoryOrder), {
    error: staleCategoryOrder, status: 409, catalog: after,
  });
  assert.equal(c.publish(shop, true, after.revisions.publish), undefined);
  assert.deepEqual(c.storefrontSnapshot(shop, false)?.categoryOrder, ["Игры", "Книги"]);

  const books = after.items.find(item => item.category === "Книги")!;
  assert.equal(c.saveAppearance(shop, "#191b18", {}, undefined, undefined, after.revisions.appearance, { featured: [books.id] }), undefined);
  const pinned = c.editorSnapshot(shop);
  assert.notEqual(pinned.revisions.appearance, after.revisions.appearance);
  assert.equal(pinned.revisions.categoryOrder, after.revisions.categoryOrder);
  assert.deepEqual(c.storefrontSnapshot(shop, false)?.categoryOrder, ["Игры", "Книги"]);
  assert.deepEqual(c.photo(books.image!.split("/").at(-1)!), photo);

  assert.equal(c.saveCategoryOrder(shop, before.categoryOrderIds, pinned.revisions.categoryOrder), undefined);
  const returned = c.editorSnapshot(shop);
  assert.deepEqual(returned.categoryOrderIds, before.categoryOrderIds);
  assert.notEqual(returned.revisions.categoryOrder, before.revisions.categoryOrder);
  assert.deepEqual(c.editorSnapshot(other), foreign);
});

test("rename and temporary categories invalidate older versions even when the order is restored", t => {
  const c = fixture(t);
  assert.equal(c.saveCategory(shop, "", "Книги"), undefined);
  const before = c.editorSnapshot(shop);
  const [books] = before.categoryRefs;
  assert.equal(c.saveCategory(shop, books.name, "  ВСЕ  ", books.revision)?.status, 400);
  assert.equal(c.saveCategory(shop, books.name, "Библиотека", books.revision), undefined);
  const renamed = c.editorSnapshot(shop);
  assert.deepEqual(renamed.categoryOrderIds, before.categoryOrderIds);
  assert.deepEqual(orderedNames(renamed), ["Библиотека"]);
  assert.notEqual(renamed.revisions.categoryOrder, before.revisions.categoryOrder);
  assert.equal(c.saveCategory(shop, "Библиотека", books.name, renamed.categoryRefs[0].revision), undefined);
  const reverted = c.editorSnapshot(shop);
  assert.deepEqual(orderedNames(reverted), [books.name]);
  assert.notEqual(reverted.revisions.categoryOrder, before.revisions.categoryOrder);
  assert.notEqual(reverted.revisions.categoryOrder, renamed.revisions.categoryOrder);

  assert.equal(c.saveCategory(shop, "", "Позже"), undefined);
  const created = c.editorSnapshot(shop);
  assert.deepEqual(orderedNames(created), [books.name, "Позже"]);
  assert.equal(c.saveCategory(shop, "Позже", "", created.categoryRefs.find(ref => ref.name === "Позже")!.revision), undefined);
  const restored = c.editorSnapshot(shop);
  assert.deepEqual(restored.categoryOrderIds, reverted.categoryOrderIds);
  assert.deepEqual(restored.categoryRefs, reverted.categoryRefs);
  assert.deepEqual(c.saveCategoryOrder(shop, restored.categoryOrderIds, reverted.revisions.categoryOrder), {
    error: staleCategoryOrder, status: 409, catalog: restored,
  });

  assert.equal(c.saveCategory(shop, books.name, "", restored.categoryRefs[0].revision), undefined);
  const empty = c.editorSnapshot(shop);
  assert.deepEqual(empty.categoryOrderIds, []);
  assert.equal(c.saveCategoryOrder(shop, [], empty.revisions.categoryOrder), undefined);
  assert.deepEqual(c.editorSnapshot(shop), empty);
});

test("renaming a legacy padded category matches its exact name and revision", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL);
    INSERT INTO sellers VALUES ('books','',X'');
  `);
  const c = catalog(db);
  const padded = " ВСЕ ";
  const plain = "ВСЕ";
  const insertCategory = db.prepare("INSERT INTO shop_categories(owner,name) VALUES(?,?)");
  const insertProduct = db.prepare("INSERT INTO listings(id,owner,item,photoId,photo) VALUES(?,?,?,?,?)");
  for (const [id, category] of [["books", "Книги"], ["padded", padded], ["plain", plain]]) {
    insertCategory.run(shop, category);
    insertProduct.run(id, shop, JSON.stringify({
      id, title: "Путеводитель", category, priceKopecks: 150050, image: `/api/catalog/${id}`, variants: [{ id, inStock: true }],
    }), id, photo);
  }

  const stale = c.editorSnapshot(shop).categoryRefs.find(ref => ref.name === padded)!;
  db.prepare("UPDATE shop_categories SET revision=lower(hex(randomblob(16))) WHERE owner=? AND name=?").run(shop, padded);
  const before = c.editorSnapshot(shop);
  const current = before.categoryRefs.find(ref => ref.name === padded)!;
  const neighbor = before.categoryRefs.find(ref => ref.name === plain)!;
  assert.deepEqual(c.saveCategory(shop, padded, "Литература", stale.revision), {
    error: staleCategory, status: 409, catalog: before,
  });
  assert.deepEqual(c.editorSnapshot(shop), before);

  assert.equal(c.saveCategory(shop, padded, "  Литература  ", current.revision), undefined);
  const renamed = c.editorSnapshot(shop);
  const renamedRef = renamed.categoryRefs.find(ref => ref.name === "Литература")!;
  assert.equal(renamedRef.id, current.id);
  assert.notEqual(renamedRef.revision, current.revision);
  assert.deepEqual(renamed.categoryRefs.find(ref => ref.name === plain), neighbor);
  assert.deepEqual(renamed.categoryOrderIds, before.categoryOrderIds);
  assert.deepEqual(orderedNames(renamed), ["Книги", "Литература", plain]);
  assert.notEqual(renamed.revisions.categoryOrder, before.revisions.categoryOrder);
  assert.equal(renamed.items.find(item => item.id === "padded")?.category, "Литература");
  assert.deepEqual(renamed.items.find(item => item.id === "plain"), before.items.find(item => item.id === "plain"));
  assert.equal(c.publish(shop, true, before.revisions.publish), stalePublication);
  assert.equal(c.publish(shop, true, renamed.revisions.publish), undefined);
  assert.deepEqual(c.storefrontSnapshot(shop, false)?.categoryOrder, ["Книги", "Литература"]);
});
