import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { openStore } from "../src/entities/seller/store.ts";

const shop = "seller_one";
const other = "seller_two";
const photo = new Uint8Array([1, 2]);
const gallery = [new Uint8Array([3, 4]), new Uint8Array([5, 6])];
const photoId = (url: string) => url.split("/").at(-1)!;

function fixture(t: TestContext, title = "Лампа с регулируемым светом") {
  const store = openStore(":memory:");
  t.after(() => store.close());
  assert.ok(store.ensureOwner(shop, "seller-one"));
  assert.ok(store.ensureOwner(other, "seller-two"));
  const { catalog } = store;
  const form = new FormData();
  for (const [name, value] of [
    ["title", title], ["category", "Освещение"], ["price", "5999,50"], ["description", "Светильник для рабочего стола"],
    ["color", "Белый"], ["size", "5 Вт"], ["swatch", "#ffffff"], ["stock", "0"],
    ["color", "Чёрный"], ["size", "9 Вт"], ["swatch", "#000000"],
  ]) {
    form.append(name, value);
  }
  assert.equal(catalog.save(shop, form, photo, gallery), undefined);
  return { catalog, original: catalog.list(shop)[0] };
}

test("draft action only changes the owner's non-archived listing and hides an empty storefront", t => {
  const { catalog, original } = fixture(t);
  assert.equal(catalog.publish(shop, true), undefined);
  assert.match(catalog.setDraft(other, original.id, true) ?? "", /Товар не найден/);
  assert.deepEqual(catalog.checkoutSnapshot(shop)?.products, [original]);

  assert.equal(catalog.setDraft(shop, original.id, true), undefined);
  assert.equal(catalog.published(shop), false);
  assert.equal(catalog.checkoutSnapshot(shop), undefined);
  assert.deepEqual(catalog.list(shop, true), [{ ...original, draft: true }]);
  assert.equal(catalog.photo(photoId(original.image!)), undefined);

  assert.equal(catalog.setDraft(shop, original.id, false), undefined);
  assert.equal(catalog.published(shop), false);
  assert.deepEqual(catalog.list(shop), [original]);
  assert.equal(catalog.archive(shop, original.id, true), undefined);
  assert.match(catalog.setDraft(shop, original.id, true) ?? "", /Товар не найден/);
  assert.deepEqual(catalog.list(shop, true), [{ ...original, archived: true }]);
});

test("stock action updates every variant and preserves the other listing and publication fields", t => {
  const { catalog, original } = fixture(t);
  assert.equal(catalog.publish(shop, true), undefined);
  assert.match(catalog.setStock(other, original.id, true) ?? "", /Товар не найден/);
  assert.deepEqual(catalog.checkoutSnapshot(shop)?.products, [original]);

  for (const inStock of [false, true]) {
    assert.equal(catalog.setStock(shop, original.id, inStock), undefined);
    assert.deepEqual(catalog.checkoutSnapshot(shop)?.products, [{
      ...original,
      variants: original.variants.map(variant => ({ ...variant, inStock })),
    }]);
  }
  assert.equal(catalog.archive(shop, original.id, true), undefined);
  assert.match(catalog.setStock(shop, original.id, false) ?? "", /Товар не найден/);
  assert.ok(catalog.list(shop, true)[0].variants.every(variant => variant.inStock));
});

test("duplicate action creates a private draft with independent photos, variants and identifiers", t => {
  const title = "Л".repeat(92) + "🔆" + "а".repeat(6);
  const { catalog, original } = fixture(t, title);
  assert.match(catalog.duplicate(other, original.id) ?? "", /Товар не найден/);
  assert.deepEqual(catalog.list(other, true), []);

  assert.equal(catalog.publish(shop, true), undefined);
  assert.equal(catalog.duplicate(shop, original.id), undefined);
  const [copy, retained] = catalog.list(shop, true);
  assert.deepEqual(retained, original);
  assert.deepEqual(catalog.checkoutSnapshot(shop)?.products, [original]);
  assert.equal(copy.title, "Л".repeat(92) + " · копия");
  assert.equal(copy.draft, true);
  assert.equal(copy.archived, false);
  assert.equal(copy.priceKopecks, original.priceKopecks);
  assert.equal(copy.category, original.category);
  assert.equal(copy.description, original.description);
  assert.equal(copy.tone, original.tone);
  assert.notEqual(copy.id, original.id);
  assert.notEqual(copy.sku, original.sku);
  assert.deepEqual(copy.variants.map(({ id: _id, ...variant }) => variant),
    original.variants.map(({ id: _id, ...variant }) => variant));
  assert.ok(copy.variants.every(variant => !original.variants.some(source => source.id === variant.id)));
  assert.equal(new Set(copy.variants.map(variant => variant.id)).size, copy.variants.length);

  const originalPhotos = [original.image!, ...original.gallery!].map(photoId);
  const copyPhotos = [copy.image!, ...copy.gallery!].map(photoId);
  assert.equal(copyPhotos.length, originalPhotos.length);
  assert.equal(new Set([...originalPhotos, ...copyPhotos]).size, originalPhotos.length * 2);
  for (const id of copyPhotos) {
    assert.equal(catalog.photo(id), undefined);
    assert.equal(catalog.photo(id, other), undefined);
  }
  assert.deepEqual(copyPhotos.map(id => catalog.photo(id, shop)), [photo, ...gallery]);

  assert.equal(catalog.archive(shop, original.id, true), undefined);
  assert.equal(catalog.duplicate(shop, original.id), undefined);
  const [fromArchive] = catalog.list(shop, true);
  assert.equal(fromArchive.archived, false);
  assert.equal(fromArchive.draft, true);
  assert.equal(catalog.deleteArchived(shop, original.id), undefined);
  assert.deepEqual(copyPhotos.map(id => catalog.photo(id, shop)), [photo, ...gallery]);
  assert.ok(originalPhotos.every(id => catalog.photo(id, shop) === undefined));
  assert.equal(catalog.setDraft(shop, copy.id, false), undefined);
  assert.equal(catalog.publish(shop, true), undefined);
  assert.deepEqual(copyPhotos.map(id => catalog.photo(id)), [photo, ...gallery]);
});
