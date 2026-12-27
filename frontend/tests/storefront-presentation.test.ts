import assert from "node:assert/strict";
import test from "node:test";
import { showcaseProducts } from "../src/entities/product/model/demo.ts";
import { defaultPresentation, presentationPatch, readPresentationPatch } from "../src/shared/model/appearance.ts";
import { catalogMatches } from "../src/widgets/storefront/model/filter.ts";
import { featuredFirst } from "../src/widgets/storefront/model/presentation.ts";

test("presentation accepts partial updates and rejects unsupported settings, unsafe strings and invalid lists", () => {
  assert.deepEqual(presentationPatch({}), {});
  assert.deepEqual(presentationPatch(defaultPresentation), defaultPresentation);
  assert.deepEqual(presentationPatch({ announcement: "  До пятницы  ", layout: "list" }), { announcement: "До пятницы", layout: "list" });
  assert.deepEqual(presentationPatch({ announcement: "", featured: [] }), { announcement: "", featured: [] });
  for (const invalid of [null, 1, [], "", { unknown: "red" }, { ratio: [] }, { corners: true },
    { layout: "gallery" }, { coverFocus: "end" }, { fit: 5 }, { coverMode: false }, { announcement: 5 },
    { announcement: "a".repeat(101) }, { announcement: "Привет\nмир" }, { featured: [] as string[], background: null },
    { featured: ["a", 3] }, { featured: ["", "b"] }, { featured: ["a", "a"] }, { featured: ["a", "b", "c", "d"] },
    { featured: [" a "] }, { featured: null }, JSON.parse('{"__proto__":{}}')]) {
    assert.equal(presentationPatch(invalid), undefined, JSON.stringify(invalid));
  }
});

test("the JSON boundary rejects duplicate fields and oversized requests, not colons inside strings", () => {
  const patch = { announcement: 'Сегодня: скидка на "Рюкзак: XL" \\ и "Сумку"', featured: ["a:b", "c"] };
  assert.deepEqual(readPresentationPatch(JSON.stringify(patch)), patch);
  assert.deepEqual(readPresentationPatch("{}"), {});
  assert.deepEqual(readPresentationPatch(JSON.stringify(defaultPresentation)), defaultPresentation);
  for (const raw of ['{"coverMode":"hidden","coverMode":"banner"}', '{"fit":"cover","f\\u0069t":"contain"}',
    '{"announcement":"","announcement":""}', '{"unknown":""}', '  [', " ".repeat(4095) + "{}"]) {
    assert.equal(readPresentationPatch(raw), undefined);
  }
});

test("featured products keep their order in the catalogue without mutating inventory or inventing hidden products", () => {
  const snapshot = structuredClone(showcaseProducts);
  const items = featuredFirst(showcaseProducts, ["cup", "laptop", "coffee"]);
  assert.deepEqual(items.slice(0, 4).map(item => item.id), ["cup", "laptop", "coffee", "book"]);
  assert.deepEqual(showcaseProducts, snapshot);
  assert.deepEqual(featuredFirst(showcaseProducts, []), snapshot);
  assert.equal(featuredFirst(showcaseProducts, ["missing", "coffee", "coffee"]).length, snapshot.length);
  assert.deepEqual(catalogMatches(items, "Книги", "", {}).map(entry => entry.product.id), ["book"]);
  assert.equal(catalogMatches(items, null, "32 ГБ", {})[0].variant.id, "vector-32-1024");
  assert.deepEqual(catalogMatches(items, null, "", {}, { availableOnly: true, order: "asc" }).slice(0, 3)
    .map(entry => entry.product.id), ["coffee", "cup", "book"]);
  assert.deepEqual(catalogMatches(items, null, "", {}, { availableOnly: false, order: "desc" })[0].product.id, "laptop");
});
