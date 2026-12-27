import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { catalog, staleCategory } from "../src/entities/seller/catalog.ts";
import { openStore } from "../src/entities/seller/store.ts";

const shop = "books";
const other = "studio";
const image = new Uint8Array([1, 2]);

function fixture(t: TestContext) {
  const store = openStore(":memory:");
  t.after(() => store.close());
  assert.ok(store.ensureOwner(shop, "41140000-0000-4000-8000-000000000001"));
  assert.ok(store.ensureOwner(other, "41140000-0000-4000-8000-000000000002"));
  return store.catalog;
}

function product(fields: Record<string, string>) {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    title: "Путеводитель", price: "1500,50", productMode: "simple", attributes: "[]", stock: "0", ...fields,
  })) form.set(field, value);
  return form;
}

test("the SQLite migration preserves explicit and implicit categories by exact owner and name", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL);
    INSERT INTO sellers VALUES ('books','',X''), ('studio','',X'');
    CREATE TABLE shop_categories(
      owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
      name TEXT NOT NULL,
      PRIMARY KEY(owner,name)
    );
    INSERT INTO shop_categories VALUES ('books','Пустая'), ('books','Книги'), ('studio','Книги');
    CREATE TABLE listings(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
      item TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, draft INTEGER NOT NULL DEFAULT 0,
      photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL
    );
  `);
  const insert = db.prepare("INSERT INTO listings(id,owner,item,archived,draft,photoId,photo) VALUES(?,?,?,?,?,?,?)");
  const items = [
    { id: "old-live", category: "Книги", archived: false, draft: false },
    { id: "old-archive", category: "книги", archived: true, draft: false },
    { id: "old-draft", category: "Альбомы", archived: false, draft: true },
  ].map(({ archived, draft, ...item }) => {
    const data = { ...item, title: "Старое издание", priceKopecks: 150050, image: `/api/catalog/${item.id}`, variants: [] };
    insert.run(item.id, shop, JSON.stringify(data), Number(archived), Number(draft), item.id, image);
    return { ...data, archived, draft };
  });

  const c = catalog(db);
  const books = c.editorSnapshot(shop);
  const studio = c.editorSnapshot(other);
  assert.deepEqual(new Set(books.categories), new Set(["Пустая", "Книги", "книги", "Альбомы"]));
  assert.deepEqual(studio.categories, ["Книги"]);
  const refs = [...books.categoryRefs, ...studio.categoryRefs];
  assert.equal(new Set(refs.map(ref => ref.id)).size, refs.length);
  assert.equal(new Set(refs.map(ref => ref.revision)).size, refs.length);
  for (const ref of refs) {
    assert.match(ref.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.ok(ref.revision);
  }
  assert.deepEqual(c.list(shop, true), items.toReversed());
  for (const item of items) assert.deepEqual(c.photo(item.id, shop), image);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.throws(() => db.prepare("INSERT INTO shop_categories(owner,name) VALUES(?,?)").run("missing", "Чужая"), /FOREIGN KEY/);
  assert.throws(() => db.prepare("INSERT INTO shop_categories(owner,name) VALUES(?,?)").run(shop, "Книги"), /UNIQUE/);
  assert.throws(() => db.prepare("INSERT INTO shop_categories(owner,name,id) VALUES(?,?,?)").run(other, "Другая", refs[0].id), /UNIQUE/);
  assert.throws(() => db.prepare("INSERT INTO shop_categories(owner,name,revision) VALUES(?,?,?)")
    .run(other, "Другая", refs[0].revision), /UNIQUE/);

  const reopened = catalog(db);
  assert.deepEqual(reopened.editorSnapshot(shop), books);
  assert.deepEqual(reopened.editorSnapshot(other), studio);
  db.prepare("INSERT INTO shop_categories(owner,name) VALUES(?,?)").run(other, "Альбомы");
  const inserted = reopened.editorSnapshot(other).categoryRefs.find(ref => ref.name === "Альбомы");
  assert.ok(inserted?.id && inserted.revision);
});

test("rename and deletion distinguish a missing category from a replacement with the same name", t => {
  const c = fixture(t);
  const name = "Путеводители";
  assert.deepEqual(c.editorSnapshot(shop).categoryRefs, []);
  assert.equal(c.saveCategory(shop, "", name), undefined);
  assert.equal(c.saveCategory(other, "", name), undefined);
  const [original] = c.editorSnapshot(shop).categoryRefs;
  const foreign = c.editorSnapshot(other);
  const before = c.editorSnapshot(shop);
  assert.deepEqual(c.saveCategory(shop, name, name, foreign.categoryRefs[0].revision), {
    error: staleCategory, status: 409, catalog: before,
  });
  assert.deepEqual(c.saveCategory(shop, "", name.toUpperCase()), {
    error: "Категория с таким названием уже есть.", status: 409, catalog: before,
  });
  assert.equal(c.saveCategory(shop, name, "", original.revision), undefined);
  const empty = c.editorSnapshot(shop);
  assert.deepEqual(c.saveCategory(shop, name, "Новое имя", original.revision), {
    error: "Категория не найдена.", status: 404, catalog: empty,
  });
  assert.equal(c.saveCategory(shop, "", name), undefined);
  const replacement = c.editorSnapshot(shop);
  const [ref] = replacement.categoryRefs;
  assert.notEqual(ref.id, original.id);
  assert.notEqual(ref.revision, original.revision);
  for (const next of ["Новое имя", ""]) {
    assert.deepEqual(c.saveCategory(shop, name, next, original.revision), {
      error: staleCategory, status: 409, catalog: replacement,
    });
  }
  assert.deepEqual(c.editorSnapshot(shop), replacement);
  assert.deepEqual(c.editorSnapshot(other), foreign);
});

test("a category keeps its ID through case-only renames and moving draft and archived listings", t => {
  const c = fixture(t);
  const name = "Книги";
  assert.equal(c.save(shop, product({ category: name, draft: "true" }), image), undefined);
  assert.equal(c.save(shop, product({ category: name }), image), undefined);
  const [saved] = c.list(shop);
  assert.equal(c.archive(shop, saved.id, true), undefined);
  assert.equal(c.save(other, product({ category: name }), image), undefined);
  const foreign = c.editorSnapshot(other);
  const before = c.editorSnapshot(shop);
  const [old] = before.categoryRefs;
  assert.deepEqual(c.saveCategory(shop, name, "", old.revision), {
    error: "Переместите товары из этой категории перед удалением.", status: 409, catalog: before,
  });
  assert.equal(c.saveCategory(shop, name, "книги", old.revision), undefined);
  const [renamed] = c.editorSnapshot(shop).categoryRefs;
  assert.equal(renamed.id, old.id);
  assert.notEqual(renamed.revision, old.revision);
  assert.deepEqual(c.list(shop, true), before.items.map(({ revision: _revision, ...item }) => ({ ...item, category: "книги" })));
  assert.deepEqual(c.list(shop), []);
  assert.equal(c.saveCategory(shop, "книги", name, renamed.revision), undefined);
  const restored = c.editorSnapshot(shop);
  assert.equal(restored.categoryRefs[0].id, old.id);
  assert.notEqual(restored.categoryRefs[0].revision, old.revision);
  assert.notEqual(restored.categoryRefs[0].revision, renamed.revision);
  assert.deepEqual(c.saveCategory(shop, name, "Раздел", old.revision), { error: staleCategory, status: 409, catalog: restored });
  assert.deepEqual(c.editorSnapshot(other), foreign);
});

test("product saves only use the selected category version and reject competing creations atomically", t => {
  const c = fixture(t);
  const name = "Книги";
  assert.equal(c.saveCategory(shop, "", name), undefined);
  assert.equal(c.saveCategory(other, "", name), undefined);
  const [original] = c.editorSnapshot(shop).categoryRefs;
  const foreign = c.editorSnapshot(other);
  const selection = product({ category: name, categoryMode: "existing", existingCategory: "true", categoryRevision: original.revision });
  assert.equal(c.saveCategory(shop, name, "", original.revision), undefined);
  assert.equal(c.save(shop, selection, image), staleCategory);
  assert.equal(c.saveCategory(shop, "", name), undefined);

  const snapshot = c.editorSnapshot(shop);
  const [replacement] = snapshot.categoryRefs;
  assert.equal(c.save(shop, selection, image), staleCategory);
  selection.set("categoryRevision", foreign.categoryRefs[0].revision);
  assert.equal(c.save(shop, selection, image), staleCategory);
  selection.delete("categoryRevision");
  assert.equal(c.save(shop, selection, image), staleCategory);
  selection.set("categoryRevision", replacement.revision);
  selection.set("category", name.toLowerCase());
  assert.equal(c.save(shop, selection, image), staleCategory);
  assert.deepEqual(c.editorSnapshot(shop), snapshot);
  selection.set("category", name);
  assert.equal(c.save(shop, selection, image), undefined);
  assert.deepEqual(c.editorSnapshot(shop).categoryRefs, [replacement]);

  const newName = "Альбомы";
  const create = product({ category: newName, categoryMode: "create" });
  assert.equal(c.save(shop, create, image), undefined);
  const after = c.editorSnapshot(shop);
  create.set("category", newName.toUpperCase());
  assert.equal(c.save(shop, create, image, [image]), staleCategory);
  assert.deepEqual(c.saveCategory(shop, name, newName.toUpperCase(), replacement.revision), {
    error: "Категория с таким названием уже есть.", status: 409, catalog: after,
  });
  assert.deepEqual(c.editorSnapshot(shop), after);
  assert.deepEqual(c.editorSnapshot(other), foreign);

  assert.equal(c.publish(shop, true), undefined);
  const published = c.checkoutSnapshot(shop)!;
  assert.equal("categoryRefs" in published, false);
  assert.deepEqual(published.products.map(item => item.category), [newName, name]);
  for (const item of published.products) assert.equal(item.revision, undefined);
});
