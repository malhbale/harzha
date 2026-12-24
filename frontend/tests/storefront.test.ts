import { test } from "node:test";
import assert from "node:assert/strict";
import { demoProducts } from "../src/entities/product/model/demo.ts";
import { isCheckoutCart } from "../src/entities/cart/model/cart.ts";
import { openStore } from "../src/entities/seller/store.ts";
import { prepareDraft } from "../src/features/checkout/model/draft.ts";
import { orderLinks } from "../src/features/checkout/model/messenger.ts";
import { filterProducts, matchingVariant } from "../src/widgets/storefront/model/filter.ts";

test("search combines words, category and in-stock sizes of the requested colour", () => {
  const match = (query: string, size = "", category = "Все") =>
    filterProducts(demoProducts, category, query, size).map(p => p.id);
  assert.deepEqual(match("  РУБАШКА   черный ", "S"), ["shirt"]);
  assert.equal(matchingVariant(demoProducts[0], "рубашка черный", "S")?.id, "shirt-black-s");
  assert.deepEqual(match("рубашка чёрный", "M"), []);
  assert.deepEqual(match("молочный чёрный", "S"), []);
  assert.deepEqual(match("104", "M", "Рубашки"), ["shirt"]);
  assert.deepEqual(match("104", "", "Брюки"), []);
  assert.deepEqual(match("лёгкая ткань"), ["shirt"]);
  assert.deepEqual(match("", "L"), ["dress"]);
});

test("checkout rejects duplicate, malformed and client-priced positions", () => {
  const item = { variantId: "variant", quantity: 1 };
  assert.ok(isCheckoutCart([item]));
  for (const bad of [null, [], [null], [item, item], [{ ...item, priceKopecks: 1 }],
    [{ ...item, variantId: " " }], ...[0, -1, 1.5, 11, "2", null].map(quantity => [{ ...item, quantity }]),
    Array.from({ length: 11 }, (_, i) => ({ ...item, variantId: String(i) }))]) {
    assert.equal(isCheckoutCart(bad), false);
  }
});

test("checkout uses current seller prices, contacts, visibility and stable variants", t => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  const shop = "atelier";
  assert.ok(db.ensureOwner(shop, "seller-one"));
  const c = db.catalog;
  const form = new FormData();
  for (const [k,v] of Object.entries({ title:"Блуза", price:"1500", category:"Блузы", color:"Чёрный", size:"L", stock:"0" })) form.set(k,v);
  assert.equal(c.save(shop, form, new Uint8Array([1])), undefined);
  assert.equal(c.checkoutSnapshot(shop), undefined);
  assert.equal(c.saveSettings(shop, { description:"", deliveryInfo:"", whatsappPhone:"12025550144", telegramUsername:"atelier_test" }), undefined);
  assert.equal(c.publish(shop,true), undefined);
  const [product] = c.checkoutSnapshot(shop)!.products;
  const items = [{ variantId: product.variants[0].id, quantity: 2 }];
  form.set("id",product.id);
  form.set("price","1599,55");
  assert.equal(c.save(shop, form), undefined);
  const { products, settings } = c.checkoutSnapshot(shop)!;
  const draft = prepareDraft(items, products);
  assert.equal(draft.totalKopecks,319910);
  assert.match(draft.message,/Чёрный, L — 2 шт/);
  const links = orderLinks(draft.message, settings);
  for (const link of [links.whatsapp, links.telegram]) assert.equal(new URL(link!).searchParams.get("text"), draft.message);
  assert.deepEqual(orderLinks("Я".repeat(2000), settings), {whatsappChat:"https://wa.me/12025550144",telegramChat:"https://t.me/atelier_test"});
  form.delete("stock");
  assert.equal(c.save(shop, form), undefined);
  assert.equal(prepareDraft(items,c.checkoutSnapshot(shop)!.products).canPrepare,false);
  c.archive(shop,product.id,true);
  assert.equal(c.checkoutSnapshot(shop),undefined);
});
