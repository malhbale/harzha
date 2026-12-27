import assert from "node:assert/strict";
import test from "node:test";
import { parsePrice, priceInput } from "../src/shared/lib/money.ts";
import { afterLocalRename, categoryStatus, defaultVariantPrice, type CategoryDraft } from "../src/_pages/seller/product-form.ts";

test("editing saved prices retains exact kopecks and leaves absent overrides blank", () => {
  assert.equal(priceInput(), "");
  for (const [kopecks, text] of [[1, "0,01"], [90, "0,90"], [70000, "700"], [73050, "730,50"], [9999999999, "99999999,99"]] as const) {
    assert.equal(priceInput(kopecks), text);
    assert.equal(parsePrice(text), kopecks);
  }
});

test("the base price can be omitted only if every variant has its own valid price", () => {
  const rows = [{ price: "1000" }, { price: " 730,30 " }, { price: "730.29" }];
  assert.equal(defaultVariantPrice(rows), "730.29");
  assert.equal(defaultVariantPrice([{ price: "0,01" }]), "0,01");
  assert.equal(defaultVariantPrice([]), undefined);
  for (const price of ["", " ", "0", "1.234", "-1", "25 ₽", "1e2"]) {
    assert.equal(defaultVariantPrice([...rows, { price }]), undefined);
  }
});

const original = { name: "Книги", id: "original", revision: "v1" };
const renamed = { ...original, name: "Альбомы", revision: "v2" };
const replacement = { ...original, id: "replacement", revision: "v3" };
const selection: CategoryDraft = { selected: original, custom: "Фотоальбомы", create: false };

test("a local rename follows the same category, preserving text in the other mode", () => {
  const change = { previous: original.name, name: renamed.name, revision: original.revision, next: renamed };
  assert.deepEqual(afterLocalRename(selection, change), { ...selection, selected: renamed });
  assert.equal(afterLocalRename(selection, { ...change, revision: "v0" }), selection);
  assert.equal(afterLocalRename(selection, { ...change, next: replacement }), selection);
  assert.equal(afterLocalRename(selection, { ...change, next: undefined }), selection);
  assert.match(categoryStatus(selection, [replacement], false).error!, /заново/);
  assert.equal(categoryStatus(selection, [original], true).error, undefined);
});

test("a new category is explicit, validated and may be replaced by an existing choice", () => {
  const draft = { ...selection, create: true };
  assert.equal(categoryStatus({ ...draft, custom: "  КНИГИ " }, [original], false).duplicate, original);
  assert.match(categoryStatus({ ...draft, custom: "вСе" }, [], false).error!, /занято/);
  assert.match(categoryStatus({ ...draft, custom: " " }, [], true).error!, /название/);
  assert.equal(categoryStatus(draft, [replacement], true).error, undefined);
  assert.ok(categoryStatus({ ...draft, create: false, selected: undefined }, [original], true).error);
});
