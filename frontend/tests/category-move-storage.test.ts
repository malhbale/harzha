import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { catalog, stalePublication, type Listing } from "../src/entities/seller/catalog.ts";
import { staleProduct } from "../src/entities/seller/product-input.ts";
import { MAX_CATEGORY_MOVE, type CategoryMove } from "../src/shared/model/category-move.ts";

const shop = "stationery";
const other = "studio";
const source = "Блокноты";
const target = "Литература";
const photo = new Uint8Array([5, 6]);
const gallery = new Uint8Array([7, 8]);

type Catalog = ReturnType<typeof catalog>;
type Snapshot = ReturnType<Catalog["editorSnapshot"]>;

function fixture(t: TestContext) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL);
    INSERT INTO sellers VALUES ('stationery','',X''), ('studio','',X'');
  `);
  return db;
}

function product(category = source, fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    title: "Блокнот", category, price: "1500,50", productMode: "simple", attributes: "[]", stock: "0", ...fields,
  })) form.set(field, value);
  return form;
}

function add(c: Catalog, form = product(), owner = shop) {
  assert.equal(c.save(owner, form, photo, [gallery]), undefined);
  return c.editorItems(owner)[0];
}

function ref(snapshot: Snapshot, name: string) {
  const category = snapshot.categoryRefs.find(ref => ref.name === name);
  assert.ok(category);
  return category;
}

function existing({ id, revision }: Snapshot["categoryRefs"][number]): CategoryMove["destination"] {
  return { kind: "existing", id, revision };
}

function create(snapshot: Snapshot, name: string): CategoryMove["destination"] {
  return { kind: "create", name, categoryOrderRevision: snapshot.revisions.categoryOrder };
}

function itemRef({ id, revision }: Listing) {
  assert.ok(revision);
  return { id, revision };
}

function conflict(c: Catalog, input: CategoryMove, current: Snapshot) {
  const result = c.moveCategory(shop, input);
  assert.ok(result.status === 409);
  assert.deepEqual(result.catalog, current);
  assert.deepEqual(c.editorSnapshot(shop), current);
}

test("a mixed move preserves products, photos, publication and category order", t => {
  const c = catalog(fixture(t));
  const withOptions = product(source, {
    title: "Блокнот с вариантами", price: "", productMode: "options",
    attributes: JSON.stringify([{ name: "Переплёт", value: "Твёрдый" }]),
    options: JSON.stringify([{ name: "Цвет" }]),
    variants: JSON.stringify([{ values: ["Чёрный"], price: "102,05", inStock: true },
      { values: ["Белый"], price: "95,50", inStock: false }]),
  });
  withOptions.delete("stock");
  const live = add(c, withOptions);
  add(c, product(source, { title: "Черновик", draft: "true" }));
  const archived = add(c, product(source, { title: "Архив" }));
  assert.equal(c.archive(shop, archived.id, true, archived.revision), undefined);
  const already = add(c, product(target));
  assert.equal(c.saveAppearance(shop, "#c2bbad", {}, undefined, undefined, undefined, { featured: [live.id] }), undefined);
  assert.equal(c.publish(shop, true), undefined);

  const before = c.editorSnapshot(shop);
  const destination = existing(ref(before, target));
  const result = c.moveCategory(shop, { items: before.items.map(itemRef), destination });
  assert.ok(result.status === 200);
  const after = result.catalog;
  assert.equal(result.movedCount, 3);
  assert.deepEqual(result.movedTo, ref(before, target));
  assert.deepEqual(after, c.editorSnapshot(shop));
  assert.deepEqual(after.categoryRefs, before.categoryRefs);
  assert.deepEqual(after.categoryOrderIds, before.categoryOrderIds);
  assert.equal(after.revisions.categoryOrder, before.revisions.categoryOrder);
  assert.deepEqual(after.appearance, before.appearance);
  assert.equal(after.published, true);
  for (const original of before.items) {
    const updated = after.items.find(item => item.id === original.id)!;
    if (original.id === already.id) assert.equal(updated.revision, original.revision);
    else assert.notEqual(updated.revision, original.revision);
    assert.deepEqual({ ...updated, revision: original.revision }, { ...original, category: target });
    assert.deepEqual(c.photo(updated.image!.split("/").at(-1)!, shop), photo);
    assert.deepEqual(c.photo(updated.gallery![0].split("/").at(-1)!, shop), gallery);
  }
  assert.equal(c.publish(shop, true, before.revisions.publish), stalePublication);
  assert.equal(c.publish(shop, true, after.revisions.publish), undefined);
  assert.deepEqual(c.storefrontSnapshot(shop, false)?.categoryOrder, [target]);
  const checkout = c.checkoutSnapshot(shop)!;
  assert.deepEqual(checkout.products.map(item => [item.id, item.category]), [[already.id, target], [live.id, target]]);
  assert.equal(checkout.products[1].priceKopecks, 9550);
  assert.deepEqual(checkout.products[1].variants, live.variants);
  for (const item of checkout.products) assert.ok(!("revision" in item) && !("edit_version" in item));
  assert.equal(c.archive(shop, live.id, true, live.revision), staleProduct);
  assert.equal(c.moveCategory(shop, { items: after.items.map(itemRef), destination }).status, 400);
  assert.deepEqual(c.editorSnapshot(shop), after);
});

test("conflicts leave the whole selection and category order untouched and a fresh create appends", t => {
  const db = fixture(t);
  const c = catalog(db);
  const first = add(c);
  const second = add(c, product(source, { title: "Второй блокнот" }));
  const foreignItem = add(c, product(target), other);
  const foreign = c.editorSnapshot(other);
  assert.equal(c.saveCategory(shop, "", target), undefined);
  const before = c.editorSnapshot(shop);
  const goal = ref(before, target);
  const destination = create(before, " Ноты ");
  for (const wrong of [itemRef(foreignItem), { id: "missing", revision: second.revision! }]) {
    conflict(c, { items: [itemRef(first), wrong], destination }, before);
  }
  conflict(c, { items: [itemRef(first)], destination: existing(ref(foreign, target)) }, before);
  assert.equal(c.setStock(shop, second.id, false, second.revision), undefined);
  conflict(c, { items: [itemRef(first), itemRef(second)], destination }, c.editorSnapshot(shop));

  assert.equal(c.saveCategory(shop, target, "Книги", goal.revision), undefined);
  assert.equal(c.saveCategory(shop, "Книги", target, ref(c.editorSnapshot(shop), "Книги").revision), undefined);
  conflict(c, { items: [itemRef(first)], destination: existing(goal) }, c.editorSnapshot(shop));
  assert.equal(c.saveCategory(shop, target, "", ref(c.editorSnapshot(shop), target).revision), undefined);
  assert.equal(c.saveCategory(shop, "", target), undefined);
  conflict(c, { items: [itemRef(first)], destination: existing(goal) }, c.editorSnapshot(shop));

  db.prepare("INSERT INTO shop_categories(owner,name) VALUES(?,?)").run(shop, " ВСЕ ");
  const withReserved = c.editorSnapshot(shop);
  assert.equal(c.moveCategory(shop, { items: [itemRef(first)], destination: existing(ref(withReserved, " ВСЕ ")) }).status, 400);
  for (const name of [" ", "  Все  ", "я".repeat(49)]) {
    assert.equal(c.moveCategory(shop, { items: [itemRef(first)], destination: create(withReserved, name) }).status, 400);
  }
  conflict(c, { items: [itemRef(first)], destination: create(withReserved, "  литература ") }, withReserved);
  assert.equal(c.saveCategory(shop, "", "Ноты"), undefined);
  assert.equal(c.saveCategory(shop, "Ноты", "", ref(c.editorSnapshot(shop), "Ноты").revision), undefined);
  const latest = c.editorSnapshot(shop);
  assert.deepEqual(latest.categoryOrderIds, withReserved.categoryOrderIds);
  conflict(c, { items: [itemRef(first)], destination: create(withReserved, "Ноты") }, latest);

  const moved = c.moveCategory(shop, { items: [itemRef(first)], destination: create(latest, " Ноты ") });
  assert.ok(moved.status === 200);
  assert.deepEqual(moved.movedTo, ref(moved.catalog, "Ноты"));
  assert.deepEqual(moved.catalog.categoryOrderIds, [...latest.categoryOrderIds, moved.movedTo.id]);
  assert.deepEqual(c.editorSnapshot(other), foreign);
});

test("new categories reject unsafe text and preserve valid Unicode", t => {
  const c = catalog(fixture(t));
  const item = itemRef(add(c));
  const before = c.editorSnapshot(shop);
  for (const name of ["Лето\uD83C", "Лето\uDF38", "Лето\u0000", "\tЛето", "Лето\u007F"]) {
    assert.equal(c.moveCategory(shop, { items: [item], destination: create(before, name) }).status, 400);
    assert.deepEqual(c.editorSnapshot(shop), before);
  }
  const moved = c.moveCategory(shop, { items: [item], destination: create(before, " Лето🌸 ") });
  assert.ok(moved.status === 200);
  assert.deepEqual(moved.movedTo, ref(moved.catalog, "Лето🌸"));
  assert.equal(moved.catalog.items[0].category, "Лето🌸");
});

test("the move rolls back if the destination disappears before the result is read", t => {
  const db = fixture(t);
  const c = catalog(db);
  const item = itemRef(add(c));
  const before = c.editorSnapshot(shop);
  db.exec(`CREATE TRIGGER remove_test_move_destination AFTER UPDATE OF item ON listings
    WHEN json_extract(NEW.item,'$.category')='Литература'
    BEGIN
      DELETE FROM shop_categories WHERE owner=NEW.owner AND name='Литература';
    END`);

  assert.throws(() => c.moveCategory(shop, { items: [item], destination: create(before, target) }), /Целевая категория/);
  assert.deepEqual(c.editorSnapshot(shop), before);
});

test("restoring a product's category or gallery does not revive an earlier revision", t => {
  const c = catalog(fixture(t));
  const first = add(c);
  assert.equal(c.saveCategory(shop, "", target), undefined);
  const before = c.editorSnapshot(shop);
  assert.equal(c.save(shop, product(source, itemRef(first))), undefined);
  assert.equal(c.setStock(shop, first.id, true, first.revision), undefined);
  assert.equal(c.archive(shop, first.id, false, first.revision), undefined);
  assert.deepEqual(c.editorSnapshot(shop), before);
  const destination = existing(ref(before, target));
  const moved = c.moveCategory(shop, { items: [itemRef(first)], destination });
  assert.ok(moved.status === 200);
  const back = c.moveCategory(shop, { items: moved.catalog.items.map(itemRef), destination: existing(ref(before, source)) });
  assert.ok(back.status === 200);
  const [restored] = back.catalog.items;
  assert.deepEqual({ ...restored, revision: first.revision }, first);
  assert.notEqual(restored.revision, first.revision);
  conflict(c, { items: [itemRef(first)], destination }, back.catalog);

  assert.equal(c.save(shop, product(source, itemRef(restored)), undefined, [gallery]), undefined);
  const withExtra = c.editorItems(shop)[0];
  assert.equal(c.save(shop, product(source, { ...itemRef(withExtra), removeGallery: withExtra.gallery![1] })), undefined);
  const latest = c.editorSnapshot(shop);
  assert.deepEqual({ ...latest.items[0], revision: restored.revision }, restored);
  conflict(c, { items: [itemRef(restored)], destination }, latest);
});

test("the additive migration preserves old tokens until a real update and accepts earlier SQL writers", t => {
  const db = fixture(t);
  db.exec(`CREATE TABLE listings(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
    item TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, draft INTEGER NOT NULL DEFAULT 0,
    photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL
  )`);
  const insert = db.prepare("INSERT INTO listings(id,owner,item,photoId,photo) VALUES(?,?,?,?,?)");
  const oldJson = JSON.stringify({ id: "legacy", category: source, priceKopecks: 150050, image: "/api/catalog/old-photo", variants: [] });
  insert.run("legacy", shop, oldJson, "old-photo", photo);
  const token = createHash("sha256").update(JSON.stringify([oldJson, 0, 0, "[]"])).digest("base64url");
  const c = catalog(db);
  assert.equal(c.editorItems(shop)[0].revision, token);
  assert.equal(c.setDraft(shop, "legacy", false, token), undefined);
  assert.equal(c.editorItems(shop)[0].revision, token);
  assert.equal(c.saveCategory(shop, "", target), undefined);
  const destination = existing(ref(c.editorSnapshot(shop), target));
  assert.equal(c.moveCategory(shop, { items: [{ id: "legacy", revision: token }], destination }).status, 200);
  const migrated = c.editorSnapshot(shop);
  assert.equal(migrated.items[0].category, target);
  assert.equal(migrated.items[0].priceKopecks, 150050);
  assert.notEqual(migrated.items[0].revision, token);
  assert.deepEqual(catalog(db).editorSnapshot(shop), migrated);
  assert.deepEqual(c.photo("old-photo", shop), photo);

  insert.run("late", shop, JSON.stringify({ id: "late", category: source, variants: [] }), "late-photo", photo);
  const late = c.editorItems(shop)[0];
  const oldUpdate = db.prepare("UPDATE listings SET draft=? WHERE owner=? AND id=?");
  oldUpdate.run(1, shop, late.id);
  oldUpdate.run(0, shop, late.id);
  const current = c.editorSnapshot(shop);
  assert.deepEqual({ ...current.items[0], revision: late.revision }, late);
  conflict(c, { items: [itemRef(late)], destination }, current);

  const oldSave = db.prepare("UPDATE listings SET item=item WHERE owner=? AND id=?");
  oldSave.run(shop, late.id);
  db.prepare("INSERT INTO listing_images(listingId,photoId,photo) VALUES(?,?,?)").run(late.id, "legacy-gallery", gallery);
  oldSave.run(shop, late.id);
  db.prepare("DELETE FROM listing_images WHERE photoId=?").run("legacy-gallery");
  const afterGallery = c.editorSnapshot(shop);
  assert.deepEqual({ ...afterGallery.items[0], revision: current.items[0].revision }, current.items[0]);
  conflict(c, { items: [itemRef(current.items[0])], destination }, afterGallery);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("the storage validates the batch limit and rolls back a failed write with the new category", t => {
  const db = fixture(t);
  const c = catalog(db);
  assert.equal(c.saveCategory(shop, "", source), undefined);
  const insert = db.prepare("INSERT INTO listings(id,owner,item,photoId,photo) VALUES(?,?,?,?,?)");
  for (let index = 0; index < MAX_CATEGORY_MOVE; index++) {
    const id = `item-${index}`;
    insert.run(id, shop, JSON.stringify({ id, category: source, variants: [] }), id, photo);
  }
  const before = c.editorSnapshot(shop);
  const items = before.items.map(itemRef).reverse();
  const destination = create(before, target);
  for (const invalid of [[], [items[0], items[0]], [...items, { id: "extra", revision: "extra" }]]) {
    const result = c.moveCategory(shop, { items: invalid, destination });
    assert.equal(result.status, 400);
    assert.equal("catalog" in result, false);
  }
  db.exec(`CREATE TRIGGER reject_test_category_move BEFORE UPDATE OF item ON listings WHEN OLD.id='item-1'
    BEGIN SELECT RAISE(ABORT,'test second write'); END`);
  assert.throws(() => c.moveCategory(shop, { items, destination }), /test second write/);
  assert.deepEqual(c.editorSnapshot(shop), before);
  db.exec("DROP TRIGGER reject_test_category_move");
  const moved = c.moveCategory(shop, { items, destination });
  assert.ok(moved.status === 200);
  assert.equal(moved.movedCount, MAX_CATEGORY_MOVE);
  assert.ok(moved.catalog.items.every(item => item.category === target));
});
