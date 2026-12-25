import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { stalePublication, staleShop } from "../src/entities/seller/catalog.ts";
import { staleProduct } from "../src/entities/seller/product-input.ts";
import { openStore } from "../src/entities/seller/store.ts";

const shop = "books";
const other = "studio";

function fixture(t: TestContext) {
  const store = openStore(":memory:");
  t.after(() => store.close());
  assert.ok(store.ensureOwner(shop, "seller-one"));
  assert.ok(store.ensureOwner(other, "seller-two"));
  const catalog = store.catalog;
  const form = new FormData();
  const values = {
    title: "Книга", price: "900", category: "Книги", productMode: "simple", attributes: "[]", stock: "0", draft: "false",
  };
  for (const [field, value] of Object.entries(values)) form.set(field, value);
  assert.equal(catalog.save(shop, form, new Uint8Array([1])), undefined);
  return catalog;
}

test("settings and appearance have separate seller revisions and reject a stale or foreign edit", t => {
  const c = fixture(t);
  const a = c.editorSnapshot(shop);
  const elsewhere = c.editorSnapshot(other);
  const info = { ...a.settings, description: "Полка", telegramUsername: "books_orders" };
  assert.equal(c.saveSettings(shop, info, elsewhere.revisions.settings), staleShop);
  assert.equal(c.saveSettings(shop, info, ""), staleShop);
  assert.equal(c.saveSettings(shop, info, a.revisions.settings), undefined);
  assert.equal(c.saveSettings(shop, a.settings, a.revisions.settings), staleShop);
  assert.deepEqual(c.settings(shop), info);
  const next = c.editorSnapshot(shop);
  assert.notEqual(next.revisions.settings, a.revisions.settings);
  assert.notEqual(next.revisions.publish, a.revisions.publish);
  assert.equal(next.revisions.appearance, a.revisions.appearance);
  assert.equal(c.saveAppearance(shop, "#eeeeee", {}, "Каталог", "olive", elsewhere.revisions.appearance), staleShop);
  assert.equal(c.saveAppearance(shop, "#eeeeee", {}, "Каталог", "olive", a.revisions.appearance), undefined);
  assert.equal(c.editorSnapshot(shop).revisions.settings, next.revisions.settings);
  assert.deepEqual(c.editorSnapshot(other), elsewhere);
});

test("replacing just a cover or logo changes the revision, a rejected edit keeps both photos", t => {
  const c = fixture(t);
  const style = () => c.editorSnapshot(shop);
  const initial = style();
  assert.equal(c.saveAppearance(shop, "#ffffff", {
    cover: new Uint8Array([1]), logo: new Uint8Array([2]),
  }, "Новинки", "olive", initial.revisions.appearance), undefined);
  for (const slot of ["cover", "logo"] as const) {
    const before = style();
    assert.equal(c.saveAppearance(shop, "#ffffff", { [slot]: new Uint8Array([3]) },
      "Новинки", "olive", before.revisions.appearance), undefined);
    const after = style();
    assert.notEqual(before.revisions.appearance, after.revisions.appearance);
    assert.notEqual(before.revisions.publish, after.revisions.publish);
    assert.equal(c.saveAppearance(shop, "#abc123", { cover: null, logo: null },
      "Старая правка", "coral", before.revisions.appearance), staleShop);
    assert.deepEqual(style(), after);
    const id = after.appearance[slot]!.split("/").at(-1)!;
    assert.equal(c.photo(id), undefined);
    assert.equal(c.photo(id, other), undefined);
    assert.deepEqual(c.photo(id, shop), new Uint8Array([3]));
  }
});

test("only the confirmed public products and contacts can go live; hiding is idempotent", t => {
  const c = fixture(t);
  const a = c.editorSnapshot(shop);
  const id = a.items[0].id;
  assert.equal(c.duplicate(shop, id), undefined);
  assert.equal(c.editorSnapshot(shop).revisions.publish, a.revisions.publish);
  assert.equal(c.setStock(shop, id, false), undefined);
  assert.equal(c.publish(shop, true, a.revisions.publish), stalePublication);
  const b = c.editorSnapshot(shop);
  assert.equal(c.saveSettings(shop, { ...b.settings, whatsappPhone: "12025550144" }, b.revisions.settings), undefined);
  assert.equal(c.publish(shop, true, b.revisions.publish), stalePublication);
  assert.equal(c.publish(shop, true, ""), stalePublication);
  assert.equal(c.published(shop), false);
  assert.equal(c.publish(shop, true, c.editorSnapshot(shop).revisions.publish), undefined);
  const publicDraft = c.checkoutSnapshot(shop)!;
  assert.equal(publicDraft.products.length, 1);
  assert.equal(publicDraft.products[0].revision, undefined);
  assert.equal("revisions" in publicDraft, false);
  assert.equal(c.publish(shop, false, a.revisions.publish), undefined);
  assert.equal(c.publish(shop, false, a.revisions.publish), undefined);
  const old = c.editorSnapshot(shop);
  c.setDraft(shop, id, true);
  assert.equal(c.publish(shop, true, old.revisions.publish), stalePublication);
  assert.match(c.publish(shop, true, c.editorSnapshot(shop).revisions.publish) ?? "", /товар/);
  assert.equal(c.published(shop), false);
});

test("quick actions and permanent deletion check the exact listing shown to the seller", t => {
  const c = fixture(t);
  const item = c.editorItems(shop)[0];
  const id = item.id;
  assert.equal(c.setStock(shop, id, false, item.revision), undefined);
  const updated = c.editorSnapshot(shop);
  assert.equal(c.setDraft(shop, id, true, item.revision), staleProduct);
  assert.equal(c.archive(shop, id, true, item.revision), staleProduct);
  assert.equal(c.setStock(shop, id, true, item.revision), staleProduct);
  assert.equal(c.duplicate(shop, id, item.revision), staleProduct);
  assert.equal(c.archive(other, id, true, updated.items[0].revision), staleProduct);
  assert.deepEqual(c.editorSnapshot(shop), updated);
  assert.equal(c.archive(shop, id, true, updated.items[0].revision), undefined);
  const archived = c.editorItems(shop)[0];
  assert.equal(c.deleteArchived(shop, id, updated.items[0].revision), staleProduct);
  assert.deepEqual(c.editorItems(shop), [archived]);
  assert.equal(c.deleteArchived(shop, id, archived.revision), undefined);
  assert.equal(c.editorItems(shop).length, 0);
});

test("a missing category returns the same owner's snapshot before its name can be reused", t => {
  const c = fixture(t);
  const name = "Путеводители";
  assert.equal(c.saveCategory(other, "", name), undefined);
  const anotherShop = c.editorSnapshot(other);
  for (const next of ["Прогулки", ""]) {
    assert.equal(c.saveCategory(shop, "", name), undefined);
    assert.equal(c.saveCategory(shop, name, ""), undefined);
    const before = c.editorSnapshot(shop);
    const failed = c.saveCategory(shop, name, next);
    assert.ok(failed && "catalog" in failed);
    assert.equal(failed.status, 404);
    assert.deepEqual(failed.catalog, before);
    assert.deepEqual(c.editorSnapshot(shop), before);
    assert.equal(c.saveCategory(shop, "", name), undefined);
    assert.ok(!failed.catalog.categories.includes(name));
    assert.equal(c.saveCategory(shop, name, ""), undefined);
  }
  assert.deepEqual(c.editorSnapshot(other), anotherShop);
});
