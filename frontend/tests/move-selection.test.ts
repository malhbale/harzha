import assert from "node:assert/strict";
import { test } from "node:test";
import { changeMoveSelection, movePageAction } from "../src/_pages/seller/move-selection-model.ts";
import type { Listing } from "../src/entities/seller/index.ts";
import { MAX_CATEGORY_MOVE } from "../src/shared/model/category-move.ts";

function item(id: string, revision = "first", values: Partial<Listing> = {}): Listing {
  return {
    id, revision, title: "Путеводитель", sku: `SKU-${id}`, description: "", category: "Книги", tone: "", image: "",
    priceKopecks: 150050, archived: false, draft: false, variants: [{ id: `${id}-v1`, inStock: true }], ...values,
  };
}

test("keeps snapshots by product ID, including original revisions and variants", () => {
  const first = item("book-1");
  const firstPage = changeMoveSelection([], [first], true);
  first.variants[0].inStock = false;
  const refreshed = item(first.id, "new", { category: "Альбомы" });
  const archived = item("book-2", "archive-base", { archived: true });
  const draft = item("book-3", "draft-base", { draft: true });
  const selected = changeMoveSelection(firstPage, [refreshed, archived, draft, archived], true);

  assert.deepEqual(selected.map(row => [row.id, row.revision, row.archived, row.draft]), [
    [first.id, "first", false, false], [archived.id, "archive-base", true, false], [draft.id, "draft-base", false, true],
  ]);
  assert.equal(selected[0].category, "Книги");
  assert.equal(selected[0].variants[0].inStock, true);
  assert.equal(firstPage.length, 1);
});

test("clears the current page without dropping selected rows on another page or filter", () => {
  const one = item("one");
  const two = item("two");
  const three = item("three");
  const selected = changeMoveSelection([], [one, two, three], true);
  const remaining = changeMoveSelection(selected, [item(one.id, "new"), three], false);

  assert.deepEqual(remaining.map(row => row.id), [two.id]);
  assert.deepEqual(selected.map(row => row.id), [one.id, two.id, three.id]);
  assert.equal(changeMoveSelection(remaining, [item(one.id, "new")], true)[1].revision, "new");
});

test("a page exceeding the shared maximum adds no partial selection", () => {
  const previous = changeMoveSelection([], Array.from({ length: MAX_CATEGORY_MOVE - 1 }, (_, index) => item(`picked-${index}`)), true);
  const extras = [item("extra-1"), item("extra-2")];
  assert.equal(changeMoveSelection(previous, [previous[0], ...extras], true), previous);

  const selected = changeMoveSelection(previous, [previous[0], extras[0]], true);
  assert.equal(selected.length, MAX_CATEGORY_MOVE);
  assert.deepEqual(selected.slice(0, -1), previous);
  assert.equal(selected.at(-1)?.id, extras[0].id);
  assert.equal(changeMoveSelection(selected, [extras[1]], true), selected);
});

test("the page control can clear a partial selection at the limit and offers manual selection when space is short", () => {
  assert.equal(movePageAction(0, 0, 2), undefined);
  assert.equal(movePageAction(12, 4, 8), "select");
  assert.equal(movePageAction(12, 4, 7), "manual");
  assert.equal(movePageAction(12, 12, 7), "clear");
  assert.equal(movePageAction(12, 4, 0), "clear");
  assert.equal(movePageAction(12, 0, 0), "manual");
});
