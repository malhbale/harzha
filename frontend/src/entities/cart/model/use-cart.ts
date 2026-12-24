"use client";

import { useEffect, useState } from "react";
import { addItem, changeQuantity, normalizeCart, replaceVariant, type CartItem } from "./cart";

export function useCart(shopSlug: string, persist = true) {
  const storageKey = `harzha.cart.${shopSlug}`;
  const [items, setItems] = useState<CartItem[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!persist) {
      setLoadedKey(storageKey);
      return;
    }
    let saved: CartItem[] = [];
    try {
      saved = normalizeCart(JSON.parse(window.localStorage.getItem(storageKey) ?? "[]"));
    } catch { /* Local storage may be unavailable in the in-app browser. */ }
    setItems(saved);
    setLoadedKey(storageKey);
  }, [storageKey, persist]);

  useEffect(() => {
    if (!persist || loadedKey !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(items));
    } catch { /* Keep the cart in memory while this page is open. */ }
  }, [items, loadedKey, storageKey, persist]);

  return {
    items: loadedKey === storageKey ? items : [],
    ready: loadedKey === storageKey,
    add: (variantId: string) => setItems((current) => addItem(current, variantId)),
    change: (variantId: string, quantity: number) =>
      setItems((current) => changeQuantity(current, variantId, quantity)),
    replaceVariant: (oldId: string, newId: string) =>
      setItems((current) => replaceVariant(current, oldId, newId)),
  };
}
