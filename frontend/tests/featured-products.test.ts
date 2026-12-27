import assert from "node:assert/strict";
import { test } from "node:test";
import { moveFeaturedProduct, searchFeaturedProducts } from "../src/_pages/seller/featured-products-model.ts";
import type { Product } from "../src/shared/model/product.ts";

const products: Product[] = [
  { id: "first", title: "Тёмный чай", sku: "TM-260", category: "Чай и кофе" },
  { id: "second", title: "Керамическая чашка", sku: "260", category: "Посуда" },
  { id: "third", title: "Белый чай", sku: "BL-100", category: "Чай и кофе" },
].map(product => ({ ...product, tone: "#ffffff", priceKopecks: 100, description: "", variants: [] }));

test("featured product search matches title, SKU and category in catalog order", () => {
  assert.deepEqual(searchFeaturedProducts(products, "  кофе   ТЕМНЫЙ "), [products[0]]);
  assert.deepEqual(searchFeaturedProducts(products, "260"), [products[0], products[1]]);
  assert.deepEqual(searchFeaturedProducts(products, "bl-100 ЧАЙ"), [products[2]]);
  assert.deepEqual(searchFeaturedProducts(products, "белый посуда"), []);
  assert.equal(searchFeaturedProducts(products, "   "), products);
});

test("featured product moves swap adjacent positions and preserve unavailable entries", () => {
  const ids = ["first", "unavailable", "third"];
  assert.deepEqual(moveFeaturedProduct(ids, 2, -1), ["first", "third", "unavailable"]);
  assert.deepEqual(moveFeaturedProduct(ids, 0, 1), ["unavailable", "first", "third"]);
  assert.deepEqual(ids, ["first", "unavailable", "third"]);
  assert.equal(moveFeaturedProduct(ids, 0, -1), ids);
  assert.equal(moveFeaturedProduct(ids, 2, 1), ids);
});
