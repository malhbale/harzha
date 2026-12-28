import assert from "node:assert/strict";
import { test } from "node:test";
import {
  catalogStyle, colorPresets, keepManualStyle, previousStyle, sameStyle, styleTemplates,
} from "../src/_pages/seller/catalog-style.ts";
import { defaultPresentation, presentationPatch } from "../src/shared/model/appearance.ts";

const [classic, menu, lookbook, gallery] = styleTemplates.map(item => item.style);

test("each storefront template is only a palette plus independently editable catalog settings", () => {
  const withContent = {
    ...defaultPresentation, coverMode: "banner" as const, coverFocus: "bottom" as const,
    announcement: "Самовывоз в субботу", featured: ["book", "coffee"],
  };
  assert.deepEqual(catalogStyle("#F8F9FB", "coral", withContent), classic);
  assert.deepEqual(menu, {
    layout: "list", ratio: "square", fit: "contain", corners: "rounded", background: "#d9e3d4", accent: "olive",
  });
  assert.equal(lookbook.ratio, "portrait");
  assert.equal(lookbook.corners, "straight");
  assert.equal(gallery.fit, "cover");
  for (const { style, sample } of styleTemplates) {
    const { accent, background, ...cards } = style;
    assert.deepEqual(presentationPatch(cards), cards);
    assert.deepEqual(Object.keys(cards).sort(), ["corners", "fit", "layout", "ratio"]);
    assert.ok(colorPresets.some(preset => preset.accent === accent && preset.background === background && preset.sample === sample));
    const updated = { ...withContent, ...cards };
    assert.deepEqual(catalogStyle(background, accent, updated), style);
    assert.equal(updated.coverMode, "banner");
    assert.equal(updated.coverFocus, "bottom");
    assert.equal(updated.announcement, "Самовывоз в субботу");
    assert.equal(updated.featured, withContent.featured);
    assert.equal(styleTemplates.filter(candidate => sameStyle(candidate.style, style)).length, 1);
  }
});

test("only an exact template is selected, including manual changes to fit, ratio, corners and colors", () => {
  assert.ok(sameStyle(menu, { ...menu }));
  for (const change of [
    { background: "#aabbcc" }, { accent: "coral" }, { layout: "grid" },
    { ratio: "adaptive" }, { fit: "cover" }, { corners: "straight" },
  ] as const) {
    assert.equal(sameStyle(menu, { ...menu, ...change }), false);
  }
});

test("a previous style can be proposed only for the matching save and never includes seller content", () => {
  const custom = catalogStyle("#acb123", "olive", { ...defaultPresentation, ratio: "portrait" });
  const history = { previous: custom, applied: menu };
  assert.deepEqual(previousStyle(history, { ...menu }), custom);
  assert.equal(previousStyle(history, gallery), undefined);
  assert.equal(previousStyle(history, custom), undefined);
  assert.equal(previousStyle(undefined, menu), undefined);
  assert.equal(previousStyle({ previous: menu, applied: menu }, menu), undefined);
});

test("undoing a template keeps later manual overrides but never touches shop content", () => {
  const withRatio = keepManualStyle(classic, { ratio: "portrait" });
  const withColor = keepManualStyle(withRatio, { background: "#AABBCC" });
  assert.deepEqual(withColor, { ...classic, ratio: "portrait", background: "#aabbcc" });
  assert.equal(keepManualStyle(withColor, { background: "#ZZ" })?.background, "#ZZ");
  const content = { ...menu, announcement: "Самовывоз", featured: ["book"], coverFocus: "bottom" };
  assert.deepEqual(keepManualStyle(withColor, content), menu);
  assert.equal(keepManualStyle(undefined, { corners: "straight" }), undefined);
  assert.equal(classic.ratio, "adaptive");
});
