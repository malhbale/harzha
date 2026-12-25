import { test } from "node:test";
import assert from "node:assert/strict";
import { afterCategoryRename, searchListing } from "../src/_pages/seller/metrics.ts";
import { variantProperties, type Product } from "../src/shared/model/product.ts";
import { matchesChoiceQuery } from "../src/shared/model/product-search.ts";
import { catalogFacets, catalogMatches, matchingVariant, retainCatalogFilters } from "../src/widgets/storefront/model/filter.ts";

const laptop: Product = {
  id: "laptop", sku: "NB-32-516", title: "Ноутбук Маяк", description: "", category: "Ноутбуки", priceKopecks: 5900000, tone: "white",
  attributes: [{ name: "Корпус", value: "Алюминиевый" }, { name: "Частота", value: "60", unit: "Гц" }],
  options: [
    { id: "ram", name: "Память", unit: "ГБ", values: [{ id: "ram-16", value: "16" }, { id: "ram-32", value: "32" }] },
    { id: "disk", name: "Накопитель", values: [{ id: "ssd-512", value: "512 ГБ" }, { id: "ssd-1", value: "1 ТБ" }] },
    { id: "color", name: "Цвет", values: [{ id: "black", value: "Чёрный" }, { id: "white", value: "Белый" }] },
  ],
  variants: [
    { id: "high", valueIds: ["ram-32", "ssd-1", "black"], inStock: true, priceKopecks: 7700000 },
    { id: "low", valueIds: ["ram-16", "ssd-512", "black"], inStock: true },
    { id: "unavailable", valueIds: ["ram-32", "ssd-512", "white"], inStock: false, priceKopecks: 5000000 },
  ],
};

function facetValue(facet: ReturnType<typeof catalogFacets>[number], value: string) {
  return facet.values.find(entry => entry.value === value)!.key;
}

test("searches attributes, exact numbers, units and SKU within one available combination", () => {
  const match = (query: string, product = laptop) => matchingVariant(product, query, {})?.id;
  assert.equal(match(""), "low");
  assert.equal(match("МАЯК алюминиевый 60Гц 32 гб"), "high");
  assert.equal(match("32ГБ 1ТБ"), "high");
  assert.equal(match("32 чёрный"), "high");
  assert.equal(match("32 чёрный 1ТБ"), "high");
  assert.equal(match("32 чёрный 512"), undefined);
  assert.equal(match("NB-32-516 16ГБ"), "low");
  assert.equal(match("32 512"), undefined);
  assert.equal(match("32ГБ 512ГБ"), undefined);
  assert.equal(match("16 ТБ"), undefined);
  assert.equal(match("1 ГБ"), undefined);
  assert.equal(match("2"), undefined);
  assert.equal(match("Белый"), undefined);
  const soldOut = { ...laptop, variants: laptop.variants.map(item => ({ ...item, inStock: false })) };
  assert.equal(match("Маяк", soldOut), "high");
  assert.equal(match("32", soldOut), undefined);
});

test("the same display values on different axes remain bound to their own filters", () => {
  const notebook = {
    ...laptop,
    options: [
      { id: "sheets", name: "Листы", values: [{ id: "blue", value: "Синий" }, { id: "green", value: "Зелёный" }] },
      { id: "cover", name: "Обложка", values: [{ id: "blue", value: "Синий" }, { id: "green", value: "Зелёный" }] },
    ],
    variants: [
      { id: "blue-cover", valueIds: ["green", "blue"], inStock: true },
      { id: "blue-sheets", valueIds: ["blue", "green"], inStock: true },
    ],
  };
  const [sheets, cover] = catalogFacets([notebook], null);
  const blueSheets = { [sheets.key]: facetValue(sheets, "Синий") };
  assert.equal(matchingVariant(notebook, "", { ...blueSheets, [cover.key]: facetValue(cover, "Зелёный") })?.id, "blue-sheets");
  assert.equal(matchingVariant(notebook, "", { ...blueSheets, [cover.key]: facetValue(cover, "Синий") }), undefined);
});

test("facets keep axes separate, use only in-stock values and drop irrelevant category selections", () => {
  const coffee = {
    ...laptop, id: "coffee", category: "Кофе", options: [], attributes: [{ name: "Помол", value: "Крупный" }],
    variants: [{ id: "only", inStock: true }],
  };
  const second = { ...laptop, id: "plastic", attributes: [{ name: "Корпус", value: "Пластиковый" }] };
  const products = [laptop, second, coffee];
  const facets = catalogFacets(products, null);
  const ram = facets.find(facet => facet.name === "Память")!;
  const disk = facets.find(facet => facet.name === "Накопитель")!;
  const shell = facets.find(facet => facet.name === "Корпус")!;
  assert.ok(shell);
  assert.ok(!facets.some(facet => facet.name === "Цвет"));
  assert.deepEqual(ram.values.map(value => value.value), ["32", "16"]);

  const onlyHigh = { [ram.key]: facetValue(ram, "32"), [disk.key]: facetValue(disk, "1 ТБ"), [shell.key]: facetValue(shell, "Алюминиевый") };
  assert.deepEqual(catalogMatches(products, null, "", onlyHigh).map(({ variant }) => variant.id), ["high"]);
  const unavailable = { ...onlyHigh, [disk.key]: facetValue(disk, "512 ГБ") };
  assert.deepEqual(catalogMatches(products, null, "", unavailable), []);
  assert.deepEqual(catalogMatches(products, null, "512", onlyHigh), []);
  assert.deepEqual(retainCatalogFilters(onlyHigh, catalogFacets(products, "Кофе")), {});
});

test("facet names normalize across products without merging different units or local ids", () => {
  function power(id: string, name: string, unit: string, value: string): Product {
    return {
      ...laptop, id, options: [{ id: id + "-option", name, unit, values: [{ id: id + "-value", value }] }],
      attributes: [], variants: [{ id: id + "-variant", valueIds: [id + "-value"], inStock: true }],
    };
  }
  const products = [
    power("a", "Мощность ", "мВт", "10"), power("b", " мощность", "мВт", "20"),
    power("c", "Мощность", "МВт", "10"), power("d", "Мощность", "МВт", "20"),
  ];
  const facets = catalogFacets(products, null);
  assert.equal(facets.length, 2);
  for (const [unit, id] of [["мВт", "a"], ["МВт", "c"]]) {
    const facet = facets.find(field => field.unit === unit)!;
    assert.deepEqual(catalogMatches(products, null, "", { [facet.key]: facetValue(facet, "10") }).map(({ product }) => product.id), [id]);
    assert.deepEqual(catalogMatches(products, null, "10 " + unit, {}).map(({ product }) => product.id), [id]);
  }
});

test("inline measurement values preserve significant case and compound units in search and facets", () => {
  const values = ["10 мВт", "10 МВт", "10 мВ", "10 МВ", "10 Вт/м²", "10 Вт", "32 ГБ"];
  const product = {
    ...laptop,
    options: [{ id: "measurement", name: "Измерение", values: values.map((value, i) => ({ id: String(i), value })) }],
    variants: values.map((_, i) => ({ id: String(i), inStock: true, valueIds: [String(i)] })),
  };
  const [facet] = catalogFacets([product], null);
  assert.equal(facet.values.length, values.length);
  for (const [index, value] of values.entries()) {
    const expected = String(index);
    assert.equal(matchingVariant(product, "", { [facet.key]: facetValue(facet, value) })?.id, expected);
    assert.equal(matchingVariant(product, value, {})?.id, expected);
    assert.equal(matchingVariant(product, value.replace(" ", ""), {})?.id, expected);
  }
  assert.equal(matchingVariant(product, "32 гб", {})?.id, "6");
  assert.equal(matchingVariant(product, "10 Вт/м", {}), undefined);
  assert.equal(matchesChoiceQuery([{ name: "Выход", value: "10", unit: "мВ" }], "10 МВ"), false);
  assert.equal(matchesChoiceQuery([{ name: "Выход", value: "10 Вт/м²" }], "10Вт/м²"), true);
  assert.equal(matchesChoiceQuery([{ name: "Память", value: "32", unit: "ГБ" }], "32 гб"), true);
});

test("compact measurements compare their units with exact case without a unit list", () => {
  for (const [smaller, larger] of [["mHz", "MHz"], ["q◇", "Q◇"]]) {
    const product: Product = {
      ...laptop,
      options: [{ id: "output", name: "Выход", values: [
        { id: "small", value: "10" + smaller },
        { id: "large", value: "10" + larger },
      ] }],
      variants: [
        { id: "cheap", valueIds: ["small"], inStock: true, priceKopecks: 10000 },
        { id: "expensive", valueIds: ["large"], inStock: true, priceKopecks: 20000 },
      ],
    };
    for (const gap of ["", " "]) {
      const higher = "10" + gap + larger;
      const lower = "10" + gap + smaller;
      assert.equal(matchingVariant(product, higher, {})?.id, "expensive");
      assert.equal(matchingVariant(product, lower, {})?.id, "cheap");
      for (const [index, variant] of product.variants.entries()) {
        const fields = variantProperties(product, variant);
        assert.equal(matchesChoiceQuery(fields, higher), index === 1);
        assert.equal(matchesChoiceQuery(fields, lower), index === 0);
      }
    }
  }
});

test("a spaced measurement cannot match a fragment of a stored unit", () => {
  for (const [amount, unit, other] of [
    ["500", "кг", "г"], ["10", "мВт", "Вт"], ["10", "MHz", "Hz"], ["100", "км/ч", "м/ч"],
    ["10", "MHz", "H"], ["1", "мг", "г"], ["20", "mg", "g"],
  ]) {
    for (const field of [
      { name: "Параметр", value: amount, unit },
      { name: "Параметр", value: amount + " " + unit },
      { name: "Параметр", value: amount + unit },
    ]) {
      const product: Product = {
        ...laptop,
        sku: amount,
        attributes: [],
        options: [{ ...field, id: "measurement", values: [{ id: "one", value: field.value }] }],
        variants: [{ id: "one", valueIds: ["one"], inStock: true }],
      };
      for (const gap of ["", " "]) {
        assert.equal(matchingVariant(product, amount + gap + other, {}), undefined);
        assert.equal(matchesChoiceQuery([field], amount + gap + other), false);
        assert.equal(matchingVariant(product, amount + gap + unit, {})?.id, "one");
        assert.equal(matchesChoiceQuery([field], amount + gap + unit), true);
      }
    }
  }
});

test("a number followed by an ordinary word can constrain two parameters", () => {
  const coffee: Product = {
    ...laptop,
    title: "Кофе",
    category: "Кофе",
    attributes: [],
    options: [
      { id: "weight", name: "Вес", unit: "г", values: [{ id: "500", value: "500" }, { id: "250", value: "250" }] },
      { id: "grind", name: "Помол", values: [{ id: "grain", value: "Зерно" }, { id: "ground", value: "Молотый" }] },
    ],
    variants: [
      { id: "ground-500", valueIds: ["500", "ground"], inStock: true },
      { id: "grain-250", valueIds: ["250", "grain"], inStock: true },
      { id: "grain-500", valueIds: ["500", "grain"], inStock: true, priceKopecks: 6000000 },
    ],
  };
  assert.equal(matchingVariant(coffee, "500 зерно", {})?.id, "grain-500");
  assert.deepEqual(coffee.variants.map(row => matchesChoiceQuery(variantProperties(coffee, row), "500 зерно")), [false, false, true]);
});

test("words after a number must occur in full outside measurements", () => {
  const attributes = [
    { name: "Описание", value: "Гель для рук, второй сорт" },
    { name: "Сорт", value: "2" },
  ];
  const product: Product = {
    ...laptop,
    title: "Гель для рук",
    description: "Второй сорт",
    attributes,
    options: [{ id: "volume", name: "Объём", unit: "мл", values: [{ id: "500", value: "500" }] }],
    variants: [{ id: "bottle", valueIds: ["500"], inStock: true }],
  };
  const fields = [...attributes, ...variantProperties(product, product.variants[0])];
  for (const query of ["500 г", "500 Вт", "500\u00a0вт", "500 гель 2 со"]) {
    assert.equal(matchingVariant(product, query, {}), undefined);
    assert.equal(matchesChoiceQuery(fields, query), false);
  }
  for (const query of ["500 гель", "500 \t ГЕЛЬ", "500\u00a0гель 2 сорт"]) {
    assert.equal(matchingVariant(product, query, {})?.id, "bottle");
    assert.equal(matchesChoiceQuery(fields, query), true);
  }
});

test("legacy products without an SKU remain searchable", () => {
  const { sku: _sku, ...legacy } = laptop;
  assert.equal(matchingVariant(legacy as Product, "Маяк 32гб", {})?.id, "high");
});

test("clothing sizes and model codes remain searchable without matching case", () => {
  const legacy: Product = {
    ...laptop,
    title: "Куртка 12Pro",
    category: "Одежда",
    attributes: [],
    options: undefined,
    variants: [
      { id: "legacy-xl", size: "XL", color: "Синий", inStock: true },
      { id: "legacy-2xl", size: "2XL", color: "Синий", inStock: true, priceKopecks: 6000000 },
    ],
  };
  const configured: Product = {
    ...legacy,
    options: [{ id: "size", name: "Размер", values: [{ id: "xl", value: "XL" }, { id: "2xl", value: "2XL" }] }],
    variants: [
      { id: "configured-xl", valueIds: ["xl"], inStock: true },
      { id: "configured-2xl", valueIds: ["2xl"], inStock: true, priceKopecks: 6000000 },
    ],
  };
  for (const product of [legacy, configured]) {
    const [regular, enlarged] = product.variants;
    for (const query of ["2XL", "2xl"]) {
      assert.equal(matchingVariant(product, "12pro " + query, {})?.id, enlarged.id);
      assert.equal(matchesChoiceQuery(variantProperties(product, enlarged), query), true);
      assert.equal(matchesChoiceQuery(variantProperties(product, regular), query), false);
    }
  }
  assert.equal(matchesChoiceQuery([{ name: "Модель", value: "12Pro" }], "12pro"), true);
});

test("seller search can locate a sold-out combination without mixing different variants", () => {
  const item = { ...laptop, archived: false, draft: true };
  for (const [query, expected] of [
    ["МАЯК алюминиевый 60Гц 32 ГБ белый 512 ГБ", true],
    ["32 ГБ чёрный 512 ГБ", false],
    ["32 ГБ белый 1 ТБ", false],
    ["16ГБ чёрный 512 ГБ", true],
    ["16 тб", false],
    ["NB-32-516", true],
  ] as const) assert.equal(searchListing(item, query), expected, query);
});

test("a category rename can follow an open edit without authorizing another simultaneous change", () => {
  const before = { ...laptop, archived: false, draft: false, revision: "before" };
  const category = "Техника";
  const renamed = { ...before, category, revision: "updated" };
  assert.equal(afterCategoryRename(before, renamed, category), renamed);
  assert.equal(afterCategoryRename(before, undefined, category), before);
  for (const change of [{ draft: true }, { archived: true }, { priceKopecks: 5900001 }, { gallery: ["photo"] }, { title: "Новый" }]) {
    assert.equal(afterCategoryRename(before, { ...renamed, ...change }, category), before);
  }
});
