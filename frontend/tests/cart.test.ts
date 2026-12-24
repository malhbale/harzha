import { test } from "node:test";
import assert from "node:assert/strict";
import { addItem, changeQuantity, normalizeCart, replaceVariant, MAX_LINES } from "../src/entities/cart/model/cart.ts";
import { demoProducts } from "../src/entities/product/model/demo.ts";
import { prepareDraft } from "../src/features/checkout/model/draft.ts";

test("combines matching variants and bounds quantity", () => {
  const items = addItem(addItem([], "shirt-white-s", 8), "shirt-white-s", 5);
  assert.deepEqual(items, [{ variantId: "shirt-white-s", quantity: 10 }]);
  assert.deepEqual(changeQuantity(items, "shirt-white-s", 0), []);
});

test("rejects malformed saved cart items and deduplicates", () => {
  assert.deepEqual(normalizeCart([{ variantId: "a", quantity: -1 }, null, { variantId: "a", quantity: 1 }, { variantId: "a", quantity: 2 }]), [{ variantId: "a", quantity: 3 }]);
});

test("limits the number of cart lines", () => {
  const items = Array.from({ length: MAX_LINES }, (_, i) => ({ variantId: String(i), quantity: 1 }));
  assert.equal(addItem(items, "extra").length, MAX_LINES);
});

test("replaces M with L, preserves quantities and other products, and drafts the new order", () => {
  const items = [{ variantId: "dress-beige-m", quantity: 2 }, { variantId: "trousers-black-s", quantity: 1 }];
  const updated = replaceVariant(items, "dress-beige-m", "dress-beige-l");
  assert.deepEqual(updated, [{ variantId: "dress-beige-l", quantity: 2 }, items[1]]);
  assert.equal(items[0].variantId, "dress-beige-m");
  assert.equal(updated[1], items[1]);
  const draft = prepareDraft(updated, demoProducts);
  assert.equal(draft.totalKopecks, 1630000);
  assert.match(draft.message, /Платье миди, арт\. 417, Бежевый, L/);
});

test("merges a replacement with an existing variant without duplicated lines", () => {
  const items = [{ variantId: "dress-beige-m", quantity: 2 }, { variantId: "trousers-black-s", quantity: 1 },
    { variantId: "dress-beige-l", quantity: 8 }];
  assert.deepEqual(replaceVariant(items, "dress-beige-m", "dress-beige-l"),
    [items[1], { variantId: "dress-beige-l", quantity: 10 }]);
});

test("keeps all quantities when a replacement exceeds the limit or has no source", () => {
  const items = [{ variantId: "dress-beige-m", quantity: 3 }, { variantId: "dress-beige-l", quantity: 8 }];
  assert.equal(replaceVariant(items, "dress-beige-m", "dress-beige-l"), items);
  assert.equal(replaceVariant(items, "absent", "dress-beige-l"), items);
  assert.equal(replaceVariant(items, "dress-beige-m", "dress-beige-m"), items);
  assert.equal(replaceVariant(items, "dress-beige-m", ""), items);
});

test("calculates exact total and prepares all selected variants", () => {
  const draft = prepareDraft([{ variantId: "shirt-white-m", quantity: 2 }, { variantId: "trousers-black-s", quantity: 1 }], demoProducts);
  assert.equal(draft.totalKopecks, 1230000);
  assert.equal(draft.canPrepare, true);
  assert.match(draft.message, /Рубашка из льна, арт\. 104, Молочный, M/);
  assert.match(draft.message, /Прямые брюки, арт\. 205, Чёрный, S/);
});

test("refuses unavailable variants", () => {
  const draft = prepareDraft([{ variantId: "shirt-black-m", quantity: 1 }], demoProducts);
  assert.equal(draft.canPrepare, false);
  assert.deepEqual(draft.unavailable, ["shirt-black-m"]);
});

import { createMessengerLink } from "../src/features/checkout/model/messenger.ts";

test("encodes full order text in a WhatsApp or Telegram URL", () => {
  const message = "Заказ: 2 шт.\nИтого 4 000 ₽";
  const whatsapp = new URL(createMessengerLink("whatsapp", "+7 (900) 000-00-00", message)!);
  assert.equal(whatsapp.origin, "https://wa.me");
  assert.equal(whatsapp.pathname, "/79000000000");
  assert.equal(whatsapp.searchParams.get("text"), message);
  const telegram = new URL(createMessengerLink("telegram", "@demo_store", message)!);
  assert.equal(telegram.origin, "https://t.me");
  assert.equal(telegram.pathname, "/demo_store");
  assert.equal(telegram.searchParams.get("text"), message);
});

test("rejects malformed contacts and very long URLs", () => {
  assert.equal(createMessengerLink("telegram", "https://example.com", "order"), null);
  assert.equal(createMessengerLink("whatsapp", "123", "order"), null);
  assert.equal(createMessengerLink("telegram", "demo_store", "а".repeat(2000)), null);
});
