import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync } from "node:fs";
import { demoProducts, showcaseProducts } from "../src/entities/product/model/demo.ts";
import { prepareDraft } from "../src/features/checkout/model/draft.ts";
import { catalogMatches } from "../src/widgets/storefront/model/filter.ts";

test("the public sample catalog keeps the original cart and every product photo", () => {
  const productIds = showcaseProducts.map(product => product.id);
  const variants = showcaseProducts.flatMap(product => product.variants.map(row => row.id));
  assert.equal(new Set(productIds).size, productIds.length);
  assert.equal(new Set(variants).size, variants.length);
  for (const product of showcaseProducts) {
    for (const path of [product.image, ...(product.gallery ?? [])]) {
      assert.ok(path && existsSync(new URL("../public" + path, import.meta.url)), product.title);
    }
  }
  for (const { id, variants } of demoProducts) {
    assert.ok(productIds.includes(id));
    for (const { id: variantId } of variants) {
      const cart = [{ variantId, quantity: 2 }];
      assert.equal(prepareDraft(cart, showcaseProducts).message, prepareDraft(cart, demoProducts).message);
    }
  }
});

test("sample search selects real in-stock combinations and the book has no invented options", () => {
  const search = (query: string) => catalogMatches(showcaseProducts, null, query, {}).map(({ variant }) => variant.id);
  assert.deepEqual(search("500 г зерно"), ["coffee-500-whole"]);
  assert.deepEqual(search("500 г фильтр"), []);
  assert.deepEqual(search("32 гб 1 ТБ"), ["vector-32-1024"]);
  assert.deepEqual(search("32 гб 512 ГБ"), []);
  assert.deepEqual(search("Поляков"), ["book-north"]);
  const draft = prepareDraft([
    { variantId: "book-north", quantity: 1 }, { variantId: "coffee-500-whole", quantity: 2 },
  ], showcaseProducts);
  assert.equal(draft.lines[0].selection, "");
  assert.equal(draft.lines[1].selection, "Вес: 500 г, Помол: Зерно");
  assert.equal(draft.totalKopecks, 417000);
});
