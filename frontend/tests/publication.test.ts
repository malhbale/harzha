import assert from "node:assert/strict";
import { test } from "node:test";
import { publicationBlocker } from "../src/_pages/seller/publication.ts";

const shop = { published: false, activeCount: 1, editing: false, dirty: { design: false, settings: false } };

test("publishing guides the seller to a ready item, then to unsaved storefront fields", () => {
  const dirty = { design: true, settings: true };
  assert.equal(publicationBlocker({ ...shop, activeCount: 0, dirty })?.section, "inventory");
  assert.equal(publicationBlocker({ ...shop, dirty: { ...dirty, inventory: true } })?.action, "Открыть товары");
  assert.equal(publicationBlocker({ ...shop, dirty: { ...dirty, categories: true } })?.section, "categories");
  assert.equal(publicationBlocker({ ...shop, dirty })?.section, "design");
  assert.equal(publicationBlocker({ ...shop, dirty: { ...dirty, design: false } })?.section, "settings");
  assert.equal(publicationBlocker(shop), undefined);
});

test("visibility keeps the open editor and allows hiding with pending appearance changes", () => {
  for (const published of [true, false]) {
    const blocker = publicationBlocker({ ...shop, published, editing: true });
    assert.equal(blocker?.section, "inventory");
    assert.equal(blocker?.action, "Вернуться к товару");
  }
  assert.equal(publicationBlocker({ ...shop, published: true, dirty: { design: true, settings: true } }), undefined);
  assert.equal(publicationBlocker({ ...shop, published: true, dirty: { ...shop.dirty, inventory: true } }), undefined);
});
