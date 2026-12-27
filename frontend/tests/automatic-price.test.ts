import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { Listing } from "../src/entities/seller/catalog.ts";
import { openStore } from "../src/entities/seller/store.ts";
import { prepareDraft } from "../src/features/checkout/model/draft.ts";

const shop = "studio";
const category = "Сумки";
const photo = new Uint8Array([5, 6]);
const missingPrice = "Укажите цену в рублях, например 2500.";

function fixture(t: TestContext) {
  const db = openStore(":memory:");
  t.after(() => db.close());
  assert.ok(db.ensureOwner(shop, "41140000-0000-4000-8000-000000000001"));
  return db.catalog;
}

function input(mode: "options" | "clothing" | "simple", price = "", prices = ["42,39", "8.07"]) {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    title: "Сумка", category, price, productMode: mode, attributes: "[]",
  })) form.set(field, value);
  const colors = ["Белый", "Красный"];
  if (mode === "options") {
    form.set("options", JSON.stringify([{ name: "Цвет" }]));
    form.set("variants", JSON.stringify(colors.map((color, i) => ({
      values: [color], price: prices[i], inStock: i === 0,
    }))));
  } else if (mode === "clothing") {
    for (const [i, color] of colors.entries()) {
      form.append("color", color);
      form.append("size", "M");
      form.append("variantPrice", prices[i]);
    }
    form.set("stock", "0");
  } else {
    form.set("stock", "0");
  }
  return form;
}

function edit(form: FormData, item: Listing) {
  form.set("id", item.id);
  form.set("category", item.category);
  form.set("revision", item.revision!);
  if (item.options?.length) {
    form.set("options", JSON.stringify(item.options.map(({ id, name, unit }) => ({ id, name, unit }))));
  }
  return form;
}

for (const mode of ["options", "clothing"] as const) {
  test(`${mode} computes its integer minimum and exposes the automatic price only to the editor`, t => {
    const c = fixture(t);
    assert.equal(c.save(shop, input(mode), photo), undefined);
    const [item] = c.editorSnapshot(shop).items;
    assert.equal(item.automaticPrice, true);
    assert.equal(item.priceKopecks, 807);
    assert.deepEqual(item.variants.map(row => row.priceKopecks), [4239, 807]);
    assert.equal(c.publish(shop, true), undefined);
    assert.equal(Object.hasOwn(c.list(shop)[0], "automaticPrice"), false);
    const { products } = c.checkoutSnapshot(shop)!;
    assert.equal(Object.hasOwn(products[0], "automaticPrice"), false);
    const [available, unavailable] = products[0].variants;
    assert.equal(prepareDraft([{ variantId: available.id, quantity: 2 }], products).totalKopecks, 8478);
    assert.equal(prepareDraft([{ variantId: unavailable.id, quantity: 1 }], products).canPrepare, false);
  });
}

test("automatic pricing rejects missing or ambiguous price input and unpriced combinations", t => {
  const c = fixture(t);
  const before = c.editorSnapshot(shop);
  const absent = input("options");
  absent.delete("price");
  const duplicate = input("options");
  duplicate.append("price", "2");
  const file = input("options");
  file.set("price", new Blob([]));
  const legacy = input("clothing");
  legacy.delete("productMode");
  legacy.delete("attributes");
  for (const form of [absent, duplicate, file, legacy, input("options", " "), input("simple"),
    input("options", "", ["2", ""]), input("clothing", "", ["2", ""])]) {
    assert.equal(c.save(shop, form, photo), missingPrice);
  }
  assert.match(c.save(shop, input("options", "", ["2", "0"]), photo) ?? "", /цену/);
  assert.match(c.save(shop, input("clothing", "", ["2", "0,001"]), photo) ?? "", /цену/);
  assert.deepEqual(c.editorSnapshot(shop), before);
});

test("an automatic price survives copying and renaming and cannot become an unconfirmed fallback", t => {
  const c = fixture(t);
  assert.equal(c.save(shop, input("options"), photo), undefined);
  const [original] = c.editorItems(shop);
  assert.equal(c.duplicate(shop, original.id, original.revision), undefined);
  const [copy] = c.editorItems(shop);
  assert.ok(copy.draft);
  assert.equal(copy.automaticPrice, true);
  assert.equal(c.setStock(shop, original.id, false, original.revision), undefined);
  const [ref] = c.editorSnapshot(shop).categoryRefs;
  assert.equal(c.saveCategory(shop, category, "Аксессуары", ref.revision), undefined);
  assert.ok(c.editorItems(shop).every(item => item.automaticPrice && item.priceKopecks === 807));

  const snapshot = c.editorSnapshot(shop);
  const current = snapshot.items.find(item => item.id === original.id)!;
  const noFallback = edit(input("options", "", ["42,39", ""]), current);
  assert.equal(c.save(shop, noFallback, photo), missingPrice);
  assert.deepEqual(c.editorSnapshot(shop), snapshot);

  const renamed = edit(input("options", "", ["42,39", "11,55"]), current);
  renamed.set("title", "Новая сумка");
  assert.equal(c.save(shop, renamed), undefined);
  const updated = c.editorItems(shop).find(item => item.id === original.id)!;
  assert.equal(updated.automaticPrice, true);
  assert.equal(updated.priceKopecks, 1155);
  assert.equal(updated.title, "Новая сумка");

  const manual = edit(input("options", "11,55", ["42,39", "11,55"]), updated);
  assert.equal(c.save(shop, manual), undefined);
  const manuallyPriced = c.editorItems(shop).find(item => item.id === original.id)!;
  assert.equal(manuallyPriced.priceKopecks, 1155);
  assert.equal(Object.hasOwn(manuallyPriced, "automaticPrice"), false);
  const fallback = edit(input("options", "11,55", ["42,39", ""]), manuallyPriced);
  assert.equal(c.save(shop, fallback), undefined);
  const withFallback = c.editorItems(shop).find(item => item.id === original.id)!;
  assert.equal(withFallback.priceKopecks, 1155);
  assert.equal(withFallback.variants[1].priceKopecks, undefined);
  assert.equal(Object.hasOwn(withFallback, "automaticPrice"), false);
});
