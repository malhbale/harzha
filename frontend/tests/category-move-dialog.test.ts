import assert from "node:assert/strict";
import { test } from "node:test";
import { showcaseProducts } from "../src/entities/product/model/demo.ts";
import { changedFields, inspectCategoryMove, productCount, type MoveDraft } from "../src/_pages/seller/category-move-draft.ts";
import { MAX_CATEGORY_MOVE, readCategoryMove } from "../src/shared/model/category-move.ts";

const selected = showcaseProducts.slice(0, 3).map((product, index) => ({
  ...product, archived: false, draft: index === 1, revision: "v" + index,
}));
const categories = selected.map((item, index) => ({ id: "c" + index, name: item.category, revision: "r" + index }));
const existing: MoveDraft = { create: false, target: categories[0], name: "", orderRevision: "old" };
const create: MoveDraft = { create: true, name: '  Витрина: "Лето"  ', orderRevision: "current" };
const refs = selected.map(({ id, revision }) => ({ id, revision }));

test("a move checks every selected version and counts just the rows that actually change category", () => {
  const copy = structuredClone(selected);
  const review = inspectCategoryMove(selected, [...selected].reverse(), categories, "current", existing);
  assert.equal(review.count, 2);
  assert.equal(review.same, 1);
  assert.deepEqual(review.payload, {
    items: refs,
    destination: { kind: "existing", id: categories[0].id, revision: categories[0].revision },
  });
  assert.equal(inspectCategoryMove(selected.slice(0, 1), selected, categories, "current", existing).payload, undefined);
  assert.equal(inspectCategoryMove(selected, selected, categories, "current", { ...existing, target: undefined }).payload, undefined);
  assert.deepEqual(selected, copy);
  assert.deepEqual([1, 2, 5, 11, 21, 100].map(productCount),
    ["1 товар", "2 товара", "5 товаров", "11 товаров", "21 товар", "100 товаров"]);
});

test("stale, deleted and re-created items or destinations never inherit a selection automatically", () => {
  assert.equal(changedFields(selected[0], { ...selected[0], revision: "v10" }), "версия товара");
  assert.equal(changedFields(selected[0], { ...selected[0], draft: true, description: "Новое описание" }), "статус, описание");
  const newer = [{ ...selected[2], revision: "v5" }, selected[0]];
  const stale = inspectCategoryMove(selected, newer, categories, "current", existing);
  assert.equal(stale.conflict, true);
  assert.equal(stale.payload, undefined);
  assert.deepEqual(stale.changes.map(pair => pair.after?.revision), [undefined, "v5"]);
  assert.deepEqual(stale.retained, [newer[1], newer[0]]);
  const reviewed = inspectCategoryMove(stale.retained, newer, categories, "current", existing);
  assert.equal(reviewed.count, 1);
  assert.deepEqual(reviewed.payload?.items.map(ref => ref.revision), ["v0", "v5"]);

  for (const replacement of [{ ...categories[0], revision: "new" }, { ...categories[0], id: "new" }]) {
    const changed = inspectCategoryMove(selected, selected, [replacement], "current", existing);
    assert.equal(changed.targetChanged, true);
    assert.equal(changed.payload, undefined);
  }
  assert.equal(inspectCategoryMove(selected, selected, categories, "new", create).payload, undefined);
  const collision = inspectCategoryMove(selected, selected, categories, "current", {
    ...create, name: " " + categories[0].name.toUpperCase() + " ",
  });
  assert.equal(collision.duplicate, categories[0]);
  assert.equal(collision.payload, undefined);
});

test("after a lost response only the complete matching destination can be shown without another write", () => {
  const exact = { id: "created", name: create.name.trim(), revision: "created-v1" };
  const moved = selected.map(item => ({ ...item, category: exact.name, revision: item.revision + "-next" }));
  const inspect = (items = moved, destination = exact, draft = create) =>
    inspectCategoryMove(selected, items, [destination], "next", draft);
  assert.equal(inspect().payload, undefined);
  assert.equal(inspect().alreadyThere, exact);
  assert.equal(inspect(moved.slice(1)).alreadyThere, undefined);
  assert.equal(inspect([selected[0], ...moved.slice(1)]).alreadyThere, undefined);
  const otherCase = { ...exact, name: exact.name.toUpperCase() };
  assert.equal(inspect(moved.map(item => ({ ...item, category: otherCase.name })), otherCase).alreadyThere, undefined);

  const choice = { ...existing, target: exact };
  assert.equal(inspect(moved, exact, choice).alreadyThere, exact);
  assert.equal(inspect(moved, { ...exact, revision: "different" }, choice).alreadyThere, undefined);
  assert.equal(inspect(moved, exact, { ...choice, name: "Не теряй меня" }).alreadyThere, undefined);
});

test("category names and references must survive a UTF-8 round trip before the move", () => {
  const destination = { kind: "create", name: "Лето🌸", categoryOrderRevision: "current" };
  const encode = (name: string, items = refs) => JSON.stringify({ items, destination: { ...destination, name } });
  for (const name of ["Лето\ud83c", "Лето\udf38", "А\udf38\ud83c", "А\u0000Б", "А".repeat(47) + "🌸"]) {
    assert.equal(readCategoryMove(encode(name)), undefined);
  }
  for (const invalid of ["\ud83c", "\udf38", "А\u0000Б", "А\nБ"]) {
    assert.equal(readCategoryMove(encode("Лето", [{ ...refs[0], id: invalid }])), undefined);
    assert.equal(readCategoryMove(encode("Лето", [{ ...refs[0], revision: invalid }])), undefined);
  }
  for (const name of [destination.name, "А".repeat(46) + "🌸"]) {
    assert.deepEqual(readCategoryMove(encode(name)), { items: refs, destination: { ...destination, name } });
  }
});

test("a new category is explicit and the wire format has exactly one value for every field", () => {
  const reviewed = inspectCategoryMove(selected, selected, categories, "current", create);
  const valid = { items: refs, destination: { kind: "create", name: 'Витрина: "Лето"', categoryOrderRevision: "current" } };
  assert.deepEqual(reviewed.payload, valid);
  const raw = JSON.stringify(valid);
  assert.deepEqual(readCategoryMove(raw), valid);
  const target = { kind: "existing", id: "ref", revision: "r" };
  const max = Array.from({ length: MAX_CATEGORY_MOVE }, (_, i) => ({ id: "legacy-" + i, revision: "v" }));
  assert.deepEqual(readCategoryMove(JSON.stringify({ items: max, destination: target })), { items: max, destination: target });
  for (const bad of [
    null, {}, [], "move", { ...valid, unknown: true }, { ...valid, items: [] }, { ...valid, items: [refs[0], refs[0]] },
    { ...valid, items: [...max, refs[0]] }, { ...valid, items: [null] }, { ...valid, items: [{ ...refs[0], extra: 1 }] },
    { ...valid, items: [{ id: 1, revision: "v" }] }, { ...valid, items: [{ id: "id", revision: "" }] },
    { ...valid, destination: { ...target, revision: "  " } }, { ...valid, destination: { ...target, kind: "unknown" } },
    { ...valid, destination: { ...target, name: "Лето" } }, { ...valid, destination: { ...valid.destination, categoryOrderRevision: null } },
    ...["  ", "строка\nдва", "вСе", "a".repeat(49)].map(name => ({ ...valid, destination: { ...valid.destination, name } })),
  ]) assert.equal(readCategoryMove(JSON.stringify(bad)), undefined, JSON.stringify(bad));
  for (const malformed of [
    raw.replace('"items":', '"items":[],"items":'),
    raw.replace('"id":', '"\\u0069d":"other","id":'),
    raw.replace('"kind":', '"kind":"existing","kind":'),
    "{", " ".repeat(32768) + raw,
  ]) assert.equal(readCategoryMove(malformed), undefined);
});
