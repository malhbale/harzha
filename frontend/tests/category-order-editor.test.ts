import assert from "node:assert/strict";
import { test } from "node:test";
import {
  moveCategory, previewCategoryTabs, reconcileCategoryOrder, sameCategoryOrder, visibleCategoryCounts,
} from "../src/_pages/seller/category-order-model.ts";

test("moves a category by one position or straight to the start without mutating its base", () => {
  const saved = ["books", "empty", "albums", "gifts"];
  const first = moveCategory(saved, "gifts", 0);
  assert.deepEqual(first, ["gifts", "books", "empty", "albums"]);
  assert.deepEqual(moveCategory(first, "empty", 3), ["gifts", "books", "albums", "empty"]);
  assert.deepEqual(moveCategory(first, "empty", 1), ["gifts", "empty", "books", "albums"]);
  assert.equal(moveCategory(first, "gifts", -1), first);
  assert.equal(moveCategory(first, "albums", 4), first);
  assert.equal(moveCategory(first, "unknown", 1), first);
  assert.equal(moveCategory(first, "books", 1), first);
  assert.deepEqual(saved, ["books", "empty", "albums", "gifts"]);
  assert.equal(sameCategoryOrder(first, saved), false);
  assert.equal(sameCategoryOrder(moveCategory(first, "gifts", 3), saved), true);
  assert.equal(sameCategoryOrder(saved.slice(0, -1), saved), false);
});

test("transfers surviving IDs and appends every new or recreated category in server order", () => {
  const draft = ["deleted", "albums", "books", "empty"];
  const server = ["books", "new", "empty", "albums", "recreated"];
  assert.deepEqual(reconcileCategoryOrder(draft, server), ["albums", "books", "empty", "new", "recreated"]);
  assert.deepEqual(reconcileCategoryOrder(draft, ["recreated"]), ["recreated"]);
  assert.deepEqual(reconcileCategoryOrder(draft, []), []);
  assert.deepEqual(reconcileCategoryOrder([], server), server);
  assert.deepEqual(draft, ["deleted", "albums", "books", "empty"]);
});

test("previews only categories with visible products and keeps out-of-stock products eligible", () => {
  const items = [
    { category: "Книги", archived: false, draft: false, variants: [{ inStock: false }] },
    { category: "Альбомы", archived: false, draft: false, variants: [{ inStock: true }] },
    { category: "Подборки", archived: false, draft: true, variants: [{ inStock: true }] },
    { category: "Подарки", archived: true, draft: false, variants: [{ inStock: true }] },
    { category: "Книги", archived: false, draft: false, variants: [{ inStock: true }] },
    { category: "Книги", archived: true, draft: false, variants: [{ inStock: true }] },
    { category: "Альбомы", archived: false, draft: true, variants: [{ inStock: true }] },
  ];
  const names = new Map([
    ["books", "Книги"], ["albums", "Альбомы"], ["collections", "Подборки"], ["gifts", "Подарки"], ["empty", "Скоро"],
  ]);
  const ids = ["empty", "albums", "deleted", "collections", "books", "gifts"];
  const counts = visibleCategoryCounts(items);
  assert.deepEqual(counts, new Map([["Книги", 2], ["Альбомы", 1]]));
  assert.deepEqual(previewCategoryTabs(ids, names, counts), ["albums", "books"]);
  assert.deepEqual(previewCategoryTabs(ids, names, visibleCategoryCounts(items.slice(0, 1))), []);
  assert.deepEqual(previewCategoryTabs(ids, names, visibleCategoryCounts([])), []);
});

test("reserved legacy names keep eligible products and never create another All tab", () => {
  const names = new Map([
    ["legacy-a", "Все"], ["legacy-b", "ВСЕ"], ["legacy-c", "все"], ["books", "Книги"], ["albums", "Альбомы"],
  ]);
  const ids = [...names.keys()];
  const counts = visibleCategoryCounts([...names.values()].map(category => ({ category, archived: false, draft: false })));
  assert.deepEqual([...counts], [...names.values()].map(name => [name, 1]));
  assert.deepEqual(previewCategoryTabs(ids, names, counts), ["books", "albums"]);
  assert.deepEqual(previewCategoryTabs(ids, names, visibleCategoryCounts([
    { category: "Все", archived: false, draft: false }, { category: "Книги", archived: false, draft: false },
  ])), []);
});
