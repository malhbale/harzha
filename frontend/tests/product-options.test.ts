import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parsePrice } from "../src/shared/lib/money.ts";
import { productPriceLabel, variantLabel, variantPrice, variantProperties } from "../src/shared/model/product.ts";
import { openStore } from "../src/entities/seller/store.ts";
import { staleProduct } from "../src/entities/seller/product-input.ts";
import { prepareDraft } from "../src/features/checkout/model/draft.ts";
import { orderLinks } from "../src/features/checkout/model/messenger.ts";
import { replaceVariant } from "../src/entities/cart/model/cart.ts";

const photo = new Uint8Array([5, 6, 7]);
const shop = "roastery";
const axes = [{ name: "Вес", unit: "г" }, { name: "Помол" }];
const combinations = [
  { values: ["250", "Зерно"], inStock: true },
  { values: ["250", "Фильтр"], inStock: false, price: "100" },
  { values: ["500", "Зерно"], inStock: true, price: "1290,25" },
];
function input(options: unknown = axes, variants: unknown = combinations) {
  const form = new FormData();
  for (const [name, value] of Object.entries({
    productMode: "options", title: "Серра", category: "Кофе", price: "745,50", draft: "false",
    attributes: JSON.stringify([{ name: "Обжарка", value: "Средняя" }]),
    options: JSON.stringify(options), variants: JSON.stringify(variants),
  })) form.set(name, value);
  return form;
}

function fixture(t: TestContext) {
  const db = openStore(":memory:");
  t.after(() => db.close());
  assert.ok(db.ensureOwner(shop, "seller-one"));
  assert.ok(db.ensureOwner("tea", "seller-two"));
  const c = db.catalog;
  assert.equal(c.save(shop, input(), photo, [photo]), undefined);
  assert.equal(c.publish(shop, true), undefined);
  const [item] = c.editorItems(shop);
  function edit(options: unknown, variants?: unknown) {
    const form = input(options, variants);
    form.set("id", item.id);
    form.set("revision", item.revision!);
    return form;
  }
  return { c, item, edit, options: item.options!.map(({ id, name, unit }) => ({ id, name, unit })) };
}

test("money parser accepts whole rubles and one or two decimal places without floating point rounding", () => {
  for (const [raw, amount] of [["0,01", 1], [" 4.5 ", 450], ["100", 10000], ["99999999,99", 9999999999]] as const) {
    assert.equal(parsePrice(raw), amount);
  }
  for (const raw of ["", "0", "0,00", "-5", "1.001", "0,1.3", "100000000", "1e2", "Infinity"]) {
    assert.equal(parsePrice(raw), undefined);
  }
});

test("only explicit combinations exist; prices, units and selection survive checkout, replacement and links", t => {
  const { c, item } = fixture(t);
  const [small, unavailable, big] = item.variants;
  assert.equal(item.variants.length, 3);
  assert.equal(small.valueIds![0], unavailable.valueIds![0]);
  assert.equal(small.valueIds![1], big.valueIds![1]);
  assert.equal(variantLabel(item, big), "Вес: 500 г / Помол: Зерно");
  assert.equal(variantPrice(item, big), 129025);
  assert.equal(variantPrice(item, small), 74550);
  assert.equal(productPriceLabel(item).replace(/\s/g,""), "от745,50₽");
  assert.equal(productPriceLabel(item, [big]).replace(/\s/g,""), "1290,25₽");
  const { products } = c.checkoutSnapshot(shop)!;
  assert.equal(products[0].revision, undefined);
  const cart = [{ variantId: small.id, quantity: 2 }];
  const first = prepareDraft(cart, products);
  assert.equal(first.totalKopecks, 149100);
  const second = prepareDraft(replaceVariant(cart, small.id, big.id), products);
  assert.equal(second.totalKopecks, 258050);
  assert.match(second.message, /Вес: 500 г, Помол: Зерно — 2 шт/);
  assert.doesNotMatch(second.message, /Обжарка|Основной|Единый|250 г|undefined/);
  const links = orderLinks(second.message, { whatsappPhone: "12025550144", telegramUsername: "test_roast" });
  for (const url of [links.whatsapp, links.telegram]) assert.equal(new URL(url!).searchParams.get("text"), second.message);
  assert.equal(prepareDraft([{ variantId: unavailable.id, quantity: 1 }], products).canPrepare, false);
  assert.equal(prepareDraft([{ variantId: "unknown", quantity: 1 }], products).canPrepare, false);
});

test("a rename, reorder, stock or price edit preserves identities independently of the display order", t => {
  const { c, item, edit, options } = fixture(t);
  const reordered = edit([options[1], { ...options[0], name: "Масса" }], [
    { values: ["  зерно ", "500"], price: "", inStock: true },
    { values: ["Фильтр", "250"], inStock: true, price: "123.45" },
    { values: ["Зерно", "250"], inStock: false },
  ]);
  assert.equal(c.save(shop, reordered), undefined);
  const [updated] = c.editorItems(shop);
  assert.equal(updated.id, item.id);
  assert.equal(updated.sku, item.sku);
  assert.equal(updated.image, item.image);
  assert.deepEqual(updated.gallery, item.gallery);
  assert.notEqual(updated.revision, item.revision);
  assert.deepEqual(updated.variants.map(row => row.id), item.variants.map(row => row.id).reverse());
  assert.deepEqual(updated.variants[0].valueIds, item.variants[2].valueIds!.slice().reverse());
  const draft = prepareDraft([{ variantId: item.variants[2].id, quantity: 1 }], c.list(shop));
  assert.equal(draft.totalKopecks, 74550);
  assert.match(draft.message, /Помол: зерно, Масса: 500 г/);
  assert.equal(c.save(shop, reordered, photo), staleProduct);
  assert.deepEqual(c.editorItems(shop), [updated]);
});

test("a changed unit or a different combination cannot silently replace an old purchase", t => {
  const { c, item, edit, options } = fixture(t);
  const form = edit(options, [{ values: ["250", "Турка"], inStock: true }, ...combinations.slice(1)]);
  assert.equal(c.save(shop, form), undefined);
  const [updated] = c.editorItems(shop);
  assert.notEqual(updated.variants[0].id, item.variants[0].id);
  assert.equal(updated.variants[2].id, item.variants[2].id);
  assert.equal(prepareDraft([{ variantId: item.variants[0].id, quantity: 2 }], [updated]).canPrepare, false);
  const unitChange = edit([{ ...options[0], unit: "Г" }, options[1]]);
  unitChange.set("revision", updated.revision!);
  assert.equal(c.save(shop, unitChange), undefined);
  const [changed] = c.editorItems(shop);
  assert.ok(changed.variants.every(row => !item.variants.some(old => old.id === row.id)));
});

test("a copy has independent option, value, variant, SKU and image IDs and remains private", t => {
  const { c, item } = fixture(t);
  assert.equal(c.duplicate(shop, item.id), undefined);
  const [copy] = c.editorItems(shop);
  assert.ok(copy.draft);
  for (const key of ["id", "sku", "image"] as const) assert.notEqual(copy[key], item[key]);
  const oldIds = new Set(item.options!.flatMap(option => [option.id, ...option.values.map(value => value.id)]));
  for (const option of copy.options!) {
    assert.ok(!oldIds.has(option.id));
    assert.ok(option.values.every(value => !oldIds.has(value.id)));
  }
  assert.deepEqual(copy.attributes, item.attributes);
  for (const [i, row] of copy.variants.entries()) {
    assert.notEqual(row.id, item.variants[i].id);
    assert.deepEqual(variantProperties(copy, row), variantProperties(item, item.variants[i]));
    assert.equal(row.priceKopecks, item.variants[i].priceKopecks);
  }
  assert.equal(c.photo(copy.image!.split("/").pop()!, "tea"), undefined);
  assert.equal(prepareDraft([{ variantId: copy.variants[0].id, quantity: 1 }], c.list(shop)).canPrepare, false);
});

test("unknown IDs, malformed prices, duplicate labels, stock coercion and mixed payloads fail atomically", t => {
  const { c, edit, item, options } = fixture(t);
  const [first, second] = options;
  assert.equal(c.save("tea", input(), photo), undefined);
  const foreign = c.editorItems("tea")[0].options![0].id;
  for (const bad of [[], null, {}, [null], [{ name: "" }], [{ name: "x", unit: null }],
    [{ ...first, id: "missing" }], [{ ...first, id: foreign }, second], [first, { ...second, id: first.id }],
    [first, { name: " вес " }], [first, { name: "ОБЖАРКА" }], [{ name: "x".repeat(41) }, second],
    [first, { name: "x", unit: "x".repeat(13) }], Array.from({ length: 5 }, (_, i) => ({ name: String(i) }))]) {
    assert.ok(c.save(shop, edit(bad), photo));
  }
  const row = combinations[0];
  for (const bad of [null, [], [null], [false], {}, [row, { ...row, values: [" 250 ", "зЕРНО"] }],
    [{ ...row, values: ["250"] }], [{ ...row, values: ["", "Зерно"] }], [{ ...row, values: ["250", "x".repeat(65)] }],
    [{ ...row, values: [250, "Зерно"] }], [{ ...row, inStock: "true" }], [{ ...row, price: 42 }],
    [{ ...row, price: "3.141" }], [{ ...row, price: "-1" }], [{ ...row, price: "0" }], [{ ...row, swatch: "#ffffff" }],
    [{ ...row, id: item.variants[0].id }], Array.from({ length: 101 }, (_, i) => ({ ...row, values: [String(i), "Зерно"] }))]) {
    assert.ok(c.save(shop, edit(options, bad), photo));
  }
  const mixed = edit(options);
  mixed.set("color", "Белый");
  assert.ok(c.save(shop, mixed, photo));
  const malformed = edit(options);
  malformed.set("variants", "{");
  assert.ok(c.save(shop, malformed, photo));
  assert.deepEqual(c.editorItems(shop), [item]);
  assert.deepEqual(c.categories(shop), ["Кофе"]);
});

test("four axes and one hundred combinations survive a real SQLite reopen", t => {
  const dir = mkdtempSync(join(tmpdir(), "harzha-options-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "catalog.sqlite");
  const old = openStore(path);
  assert.ok(old.ensureOwner(shop, "owner"));
  const form = input([{ name: "Цвет" }, { name: "Объём", unit: "мл" }, { name: "Форма" }, { name: "Материал" }],
    Array.from({ length: 100 }, (_, i) => ({
      values: ["Зелёный", String(i + 1), "Цилиндр", "А".repeat(64)], inStock: i % 2 === 0, swatch: "#128432",
    })));
  assert.equal(old.catalog.save(shop, form, photo), undefined);
  old.catalog.publish(shop, true);
  const [item] = old.catalog.editorItems(shop);
  old.close();
  const next = openStore(path);
  t.after(() => next.close());
  assert.deepEqual(next.catalog.editorItems(shop), [item]);
  assert.equal(item.variants.length, 100);
  assert.match(variantLabel(item, item.variants[98]), /Объём: 99 мл/);
  const cart = [{ variantId: item.variants[98].id, quantity: 1 }];
  assert.equal(prepareDraft(cart, next.catalog.list(shop)).totalKopecks, 74550);
  assert.equal(next.catalog.saveCategory(shop, "Кофе", "Керамика"), undefined);
  assert.equal(next.catalog.setStock(shop, item.id, false), undefined);
  assert.equal(prepareDraft(cart, next.catalog.list(shop)).canPrepare, false);
  assert.deepEqual(next.catalog.list(shop)[0].options, item.options);
});

test("dropping a genuine single option is explicit and invalidates the old cart position", t => {
  const { c, edit, options } = fixture(t);
  assert.equal(c.save(shop, edit(options, [combinations[2]])), undefined);
  const [single] = c.editorItems(shop);
  const simple = edit(options);
  simple.delete("options");
  simple.delete("variants");
  simple.set("revision", single.revision!);
  simple.set("productMode", "simple");
  simple.set("stock", "0");
  assert.equal(c.save(shop, simple), staleProduct);
  simple.set("convertVariantId", single.variants[0].id);
  assert.equal(c.save(shop, simple), undefined);
  const [updated] = c.list(shop);
  assert.deepEqual(updated.options, []);
  assert.notEqual(updated.variants[0].id, single.variants[0].id);
});

test("legacy clothing accepts price overrides and preserves swatches and IDs on ordinary edits", t => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  db.ensureOwner(shop, "owner");
  const form = new FormData();
  for (const [key, value] of Object.entries({
    title: "Рубашка", category: "Рубашки", price: "1500", color: "Белый", size: "S", stock: "0", swatch: "#FFFFFF",
  })) form.set(key, value);
  assert.equal(db.catalog.save(shop, form, photo), undefined);
  const [original] = db.catalog.editorItems(shop);
  form.set("id", original.id);
  form.set("revision", original.revision!);
  form.set("productMode", "clothing");
  form.set("attributes", "[]");
  form.set("variantPrice", "1650.05");
  assert.equal(db.catalog.save(shop, form), undefined);
  const [updated] = db.catalog.list(shop);
  assert.equal(updated.variants[0].id, original.variants[0].id);
  assert.equal(updated.variants[0].swatch, "#FFFFFF");
  assert.equal(prepareDraft([{ variantId: original.variants[0].id, quantity: 2 }], [updated]).totalKopecks, 330010);
});

test("case-sensitive units inside a value cannot redirect an existing cart to a different quantity", t => {
  const { c, edit } = fixture(t);
  const a = edit([{ name: "Мощность" }], [{ values: ["10 мВт"], inStock: true }]);
  assert.equal(c.save(shop, a), undefined);
  const [low] = c.editorItems(shop);
  const b = edit([{ id: low.options![0].id, name: "Мощность" }], [{ values: ["10 МВт"], inStock: true }]);
  b.set("revision", low.revision!);
  assert.equal(c.save(shop, b), undefined);
  const [high] = c.editorItems(shop);
  assert.notEqual(high.variants[0].id, low.variants[0].id);
  assert.equal(prepareDraft([{ variantId: low.variants[0].id, quantity: 2 }], [high]).canPrepare, false);
  const both = edit([{ id: high.options![0].id, name: "Мощность" }], [
    { values: ["10МВт"], inStock: true }, { values: ["10 мВт"], inStock: true },
  ]);
  both.set("revision", high.revision!);
  assert.equal(c.save(shop, both), undefined);
  const [choices] = c.editorItems(shop);
  assert.equal(choices.variants[0].id, high.variants[0].id);
  assert.equal(choices.options![0].values.length, 2);
  assert.equal(variantLabel(choices, choices.variants[1]), "Мощность: 10 мВт");
});

test("buyer messages distinguish values containing option separators and quotation marks", t => {
  const { c, edit } = fixture(t);
  const form = edit([{ name: "Наполнитель" }, { name: "Чехол" }], [
    { values: ["Латекс, Чехол: Хлопок", "Лён"], inStock: true },
    { values: ["Латекс", "Хлопок, Чехол: Лён"], inStock: true },
    { values: ['Латекс, Чехол: "Хлопок"', "Лён"], inStock: true },
  ]);
  assert.equal(c.save(shop, form), undefined);
  const [item] = c.list(shop);
  const messages = item.variants.map(row => prepareDraft([{ variantId: row.id, quantity: 1 }], [item]).message);
  assert.equal(new Set(messages).size, messages.length);
  assert.match(messages[0], /Наполнитель: "Латекс, Чехол: Хлопок", Чехол: Лён/);
});

test("the spelling of a clothing size cannot create duplicate combinations", t => {
  const { c, edit } = fixture(t);
  const form = edit([{ name: "Размер" }], [
    { values: ["2XL"], inStock: true }, { values: ["2xl"], inStock: true },
  ]);
  assert.match(c.save(shop, form)!, /Такой вариант уже есть/);
});
