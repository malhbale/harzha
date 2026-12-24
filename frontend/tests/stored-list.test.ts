import assert from "node:assert/strict";
import { test } from "node:test";
import { addItem, normalizeCart, replaceVariant } from "../src/entities/cart/model/cart.ts";
import { createStoredList } from "../src/shared/lib/stored-list.ts";

const key = "harzha.cart.shelf";

function fakeStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    getItem: name => values.get(name) ?? null,
    setItem(name, text) { values.set(name, text); },
    removeItem(name) { values.delete(name); },
    key: index => [...values.keys()][index] ?? null,
    clear() { values.clear(); },
  };
}

test("a second tab rereads the cart before writing, even if its storage event is delayed", () => {
  const storage = fakeStorage();
  const a = createStoredList(key, storage, normalizeCart, () => {});
  const b = createStoredList(key, storage, normalizeCart, () => {});
  assert.equal(storage.length, 0);
  assert.ok(a.commit(items => addItem(items, "book")));
  assert.ok(b.commit(items => addItem(items, "coffee", 2)));
  assert.deepEqual(JSON.parse(storage.getItem(key)!), [
    { variantId: "book", quantity: 1 }, { variantId: "coffee", quantity: 2 },
  ]);
  assert.equal(b.refresh().revision, 1);
  a.onStorage({ key, storageArea: storage, newValue: "[]" });
  assert.equal(a.refresh().items[1].quantity, 2);
  assert.ok(a.commit(items => addItem(items, "coffee", 8)));
  assert.equal(b.commit(items => replaceVariant(items, "book", "coffee")), false);
  assert.deepEqual(b.refresh().items, a.refresh().items);
  assert.equal(b.refresh().items[1].quantity, 10);
});

test("foreign keys and areas are isolated, queued A–B–A changes invalidate the old snapshot", () => {
  const storage = fakeStorage();
  const list = createStoredList(key, storage, normalizeCart, () => {});
  list.commit(items => addItem(items, "book"));
  const old = list.refresh();
  list.onStorage({ key: "harzha.cart.other", storageArea: storage, newValue: "[]" });
  list.onStorage({ key: "harzha.favorites.shelf", storageArea: storage, newValue: "[]" });
  list.onStorage({ key, storageArea: fakeStorage(), newValue: "[]" });
  assert.equal(list.refresh(), old);
  list.onStorage({ key, storageArea: storage, newValue: "[]" });
  assert.notEqual(list.refresh(), old);
  assert.deepEqual(list.refresh().items, old.items);
  storage.clear();
  list.onStorage({ key: null, storageArea: storage, newValue: null });
  assert.deepEqual(list.refresh().items, []);
  assert.equal(storage.length, 0);
});

test("denied writes preserve later changes in memory without rereading an old cart", () => {
  const storage = fakeStorage();
  storage.setItem(key, JSON.stringify([{ variantId: "book", quantity: 1 }]));
  const list = createStoredList(key, storage, normalizeCart, () => {});
  storage.setItem = () => { throw new Error("quota"); };
  assert.ok(list.commit(items => addItem(items, "coffee")));
  assert.equal(list.persistent, false);
  assert.ok(list.commit(items => addItem(items, "coffee")));
  assert.equal(list.refresh().items[1].quantity, 2);
  assert.equal(JSON.parse(storage.getItem(key)!).length, 1);
});

test("a corrupt value is left alone until an explicit edit, preview never shares stored values", () => {
  const storage = fakeStorage();
  storage.setItem(key, "not json");
  const list = createStoredList(key, storage, normalizeCart, () => {});
  const preview = createStoredList(key, undefined, normalizeCart, () => {});
  assert.deepEqual(list.initial.items, []);
  assert.equal(storage.getItem(key), "not json");
  list.commit(items => addItem(items, "cup"));
  preview.commit(items => addItem(items, "book"));
  assert.deepEqual(preview.refresh().items, [{ variantId: "book", quantity: 1 }]);
  assert.deepEqual(list.refresh().items, [{ variantId: "cup", quantity: 1 }]);
});
