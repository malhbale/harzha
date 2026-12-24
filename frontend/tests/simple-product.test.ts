import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../src/entities/seller/store.ts";
import { staleProduct } from "../src/entities/seller/product-input.ts";
import { normalizeCart } from "../src/entities/cart/model/cart.ts";
import { prepareDraft } from "../src/features/checkout/model/draft.ts";
import { filterProducts } from "../src/widgets/storefront/model/filter.ts";

const shop = "shelf";
const image = new Uint8Array([9, 8, 7]);
const attributes = [{ name: "Автор", value: "Лев Поляков" }, { name: "Объём", value: "320", unit: "стр." }];
function book() {
  const form = new FormData();
  for (const [k,v] of Object.entries({
    productMode: "simple", price: "895,50", title: "Северные тропы", category: "Книги",
    stock: "0", attributes: JSON.stringify(attributes), draft: "false",
  })) form.set(k,v);
  return form;
}

function legacy() {
  const form = book();
  form.delete("productMode");
  form.delete("attributes");
  form.set("color", "Основной");
  form.set("size", "Единый");
  return form;
}

test("a book has no choices, searchable attributes, exact kopecks, and an independent draft copy", t => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  assert.ok(db.ensureOwner(shop, "seller-one"));
  assert.ok(db.ensureOwner("other", "seller-two"));
  const c = db.catalog;
  const form = book();
  assert.equal(c.save(shop, form, image, [image]), undefined);
  assert.equal(c.publish(shop, true), undefined);
  const [item] = c.checkoutSnapshot(shop)!.products;
  assert.deepEqual(item.attributes, attributes);
  assert.deepEqual(item.options, []);
  const variantId = item.variants[0].id;
  assert.deepEqual(item.variants, [{ id: variantId, inStock: true }]);
  assert.deepEqual(filterProducts([item], "Книги", "поляков 320 стр", ""), [item]);
  assert.deepEqual(filterProducts([item], "Все", "", "Единый"), []);
  const cart = [{ variantId, quantity: 2 }];
  const draft = prepareDraft(cart, [item]);
  assert.equal(draft.totalKopecks, 179100);
  assert.match(draft.message, new RegExp("арт. " + item.sku + " — 2 шт."));
  assert.doesNotMatch(draft.message, /Основной|Единый|undefined|Автор|стр\./);
  form.set("id", item.id);
  form.set("revision", c.editorItems(shop)[0].revision!);
  form.set("price", "905.12");
  assert.ok(c.save("other", form));
  assert.equal(c.save(shop, form), undefined);
  assert.equal(prepareDraft(cart, c.list(shop)).totalKopecks, 181024);
  assert.equal(c.list(shop)[0].image, item.image);
  assert.deepEqual(c.list(shop)[0].gallery, item.gallery);
  assert.equal(c.duplicate(shop, item.id), undefined);
  const [copy] = c.list(shop, true);
  assert.ok(copy.draft);
  assert.deepEqual(copy.attributes, attributes);
  assert.deepEqual(copy.options, []);
  assert.notEqual(copy.variants[0].id, variantId);
  assert.equal(c.photo(copy.image!.split("/").pop()!, "other"), undefined);
  assert.equal(c.setStock(shop, item.id, false), undefined);
  assert.equal(prepareDraft(cart, c.list(shop)).canPrepare, false);
  assert.equal(c.setDraft(shop, item.id, true), undefined);
  assert.equal(c.checkoutSnapshot(shop), undefined);
});

test("old literal values survive reopening, and only explicit conversion retains the same saved cart line", t => {
  const dir = mkdtempSync(join(tmpdir(), "harzha-book-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "catalog.sqlite");
  const old = openStore(path);
  assert.ok(old.ensureOwner(shop, "old-seller"));
  const original = legacy();
  assert.equal(old.catalog.save(shop, original, image, [image]), undefined);
  old.catalog.publish(shop, true);
  const [item] = old.catalog.list(shop);
  const variantId = item.variants[0].id;
  const cart = normalizeCart(JSON.parse(JSON.stringify([{ variantId, quantity: 3 }])));
  old.close();
  const next = openStore(path);
  t.after(() => next.close());
  const c = next.catalog;
  assert.equal(next.ensureOwner(shop, "somebody-else"), false);
  assert.deepEqual(c.checkoutSnapshot(shop)?.products, [item]);
  assert.match(prepareDraft(cart, c.list(shop)).message, /Основной, Единый/);
  const form = book();
  form.set("id", item.id);
  form.set("revision", c.editorItems(shop)[0].revision!);
  assert.equal(c.save(shop, form), staleProduct);
  form.set("convertVariantId", "different");
  assert.equal(c.save(shop, form), staleProduct);
  assert.deepEqual(c.list(shop), [item]);
  form.set("convertVariantId", variantId);
  assert.equal(c.save(shop, form), undefined);
  const [updated] = c.list(shop);
  assert.deepEqual(updated, { ...item, options: [], attributes, variants: [{ id: variantId, inStock: true }] });
  assert.match(prepareDraft(cart, [updated]).message, /— 3 шт/);
  original.set("id", item.id);
  assert.equal(c.save(shop, original), staleProduct);
  original.set("productMode", "clothing");
  original.set("attributes", "[]");
  original.set("revision", String(form.get("revision")));
  assert.equal(c.save(shop, original), staleProduct);
  assert.deepEqual(c.list(shop), [updated]);
});

test("a stale editor cannot revert stock or visibility, or replace photos after another save", t => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  db.ensureOwner(shop, "one");
  const c = db.catalog;
  const form = book();
  assert.equal(c.save(shop, form, image), undefined);
  const [item] = c.editorItems(shop);
  assert.ok(item.revision);
  assert.equal(c.list(shop)[0].revision, undefined);
  form.set("id", item.id);
  for (const update of [
    () => c.setStock(shop, item.id, false),
    () => c.setDraft(shop, item.id, true),
    () => c.save(shop, form, undefined, [image]),
    () => c.archive(shop, item.id, true),
  ]) {
    form.set("revision", c.editorItems(shop)[0].revision!);
    assert.equal(update(), undefined);
    const saved = c.editorItems(shop);
    assert.equal(c.save(shop, form, image), staleProduct);
    assert.deepEqual(c.editorItems(shop), saved);
  }
});

test("bad attributes or ambiguous stock fail before any writes to the catalog", t => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  assert.ok(db.ensureOwner(shop, "one"));
  const c = db.catalog;
  const form = book();
  for (const bad of [null, {}, [null], [{ name: "x", value: "" }], [{ name: "Author", value: 42 }],
      [{ name: " ", value: "x" }], [...attributes, { name: " АВТОР ", value: "Кто-то" }],
      [{ name: "a", value: "x", unit: "x".repeat(13) }], Array.from({ length: 16 }, (_, i) => ({ name: String(i), value: "x" }))]) {
    form.set("attributes", JSON.stringify(bad));
    assert.ok(c.save(shop, form, image));
  }
  for (const [key, value] of [["productMode", "other"], ["color", "x"], ["size", "y"], ["stock", "1"], ["attributes", "oops"]]) {
    const bad = book();
    bad.set(key, value);
    assert.ok(c.save(shop, bad, image));
  }
  assert.deepEqual(c.list(shop, true), []);
  assert.deepEqual(c.categories(shop), []);
});
