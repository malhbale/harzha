import assert from "node:assert/strict";
import { test } from "node:test";
import { variantPrice, type Product, type ProductVariant } from "../src/shared/model/product.ts";
import { catalogFacets, catalogMatches, defaultPreferences } from "../src/widgets/storefront/model/filter.ts";

function item(id: string, title: string, priceKopecks: number, variants: ProductVariant[] = [{ id, inStock: true }]): Product {
  return { id, sku: id, title, priceKopecks, variants, description: "", category: "Одежда", tone: "white" };
}

test("price order uses the available minimum or the sold-out minimum and preserves ties", () => {
  const soldOut = item("sold", "Шарф", 50000, [
    { id: "sold-first", inStock: false },
    { id: "sold-cheapest", inStock: false, priceKopecks: 8000 },
  ]);
  const matchingPrice = item("tie", "Шапка", 17500);
  const multiple = item("multiple", "Свитер", 21000, [
    { id: "unavailable", inStock: false, priceKopecks: 4000 },
    { id: "available-first", inStock: true },
    { id: "available-cheapest", inStock: true, priceKopecks: 17500 },
  ]);
  const affordable = item("affordable", "Платок", 11000);
  const products = [matchingPrice, soldOut, multiple, affordable];

  assert.deepEqual(catalogMatches(products, null, "", {}).map(({ product }) => product.id),
    ["tie", "sold", "multiple", "affordable"]);
  const ascending = catalogMatches(products, null, "", {}, { ...defaultPreferences, order: "asc" });
  assert.deepEqual(ascending.map(({ product, variant }) => [variant.id, variantPrice(product, variant)]), [
    ["sold-cheapest", 8000], ["affordable", 11000], ["tie", 17500], ["available-cheapest", 17500],
  ]);
  assert.deepEqual(catalogMatches(products, null, "", {}, { ...defaultPreferences, order: "desc" }).map(({ product }) => product.id),
    ["tie", "multiple", "affordable", "sold"]);
  assert.deepEqual(products, [matchingPrice, soldOut, multiple, affordable]);
  assert.equal(soldOut.variants[0].id, "sold-first");
});

test("title order follows Russian collation and keeps equal names in catalog order", () => {
  const products = [
    item("scarf", "Шарф", 50000),
    item("hat", "берет", 40000),
    item("jacket-first", "Анорак", 30000),
    item("jacket-second", "анорак", 20000),
  ];
  assert.deepEqual(catalogMatches(products, null, "", {}, { ...defaultPreferences, order: "title" }).map(({ product }) => product.id),
    ["jacket-first", "jacket-second", "hat", "scarf"]);
});

test("search, category, facet, and availability refine the same matched combinations before sorting", () => {
  const products = [
    item("shirt", "Рубашка Север", 21000, [
      { id: "black-s", color: "Чёрный", size: "S", inStock: true, priceKopecks: 10000 },
      { id: "black-m", color: "Чёрный", size: "M", inStock: true },
    ]),
    item("sweater", "Свитер Север", 18000, [{ id: "sweater-m", color: "Чёрный", size: "M", inStock: true }]),
    item("coat", "Пальто Север", 12000, [
      { id: "white-m", color: "Белый", size: "M", inStock: true },
      { id: "unavailable-black-m", color: "Чёрный", size: "M", inStock: false },
    ]),
    { ...item("elsewhere", "Жилет Север", 1000, [{ id: "vest-m", color: "Чёрный", size: "M", inStock: true }]), category: "Другое" },
    item("sold", "Свитшот Север", 11000, [{ id: "sold-m", color: "Серый", size: "M", inStock: false }]),
  ];
  const preferences = { order: "asc", availableOnly: true } as const;
  const variantIds = (matches: ReturnType<typeof catalogMatches>) => matches.map(({ variant }) => variant.id);
  assert.deepEqual(variantIds(catalogMatches(products, "Одежда", "Север чёрный", {}, preferences)), ["black-s", "sweater-m"]);

  const size = catalogFacets(products, "Одежда").find(facet => facet.name === "Размер")!;
  const selection = { [size.key]: size.values.find(value => value.value === "M")!.key };
  assert.deepEqual(variantIds(catalogMatches(products, "Одежда", "Север чёрный", selection, preferences)), ["sweater-m", "black-m"]);
  assert.deepEqual(variantIds(catalogMatches(products, "Одежда", "Свитшот Север", {})), ["sold-m"]);
  assert.deepEqual(catalogMatches(products, "Одежда", "Свитшот Север", {}, preferences), []);
});
