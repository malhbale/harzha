"use client";

import { useEffect, useState } from "react";
import { addItem, changeQuantity, normalizeCart, type CartItem } from "./cart";

export function useCart(shopSlug: string) {
  const storageKey = `harzha.cart.${shopSlug}`;
  const [items, setItems] = useState<CartItem[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  useEffect(() => {
    let saved: CartItem[] = [];
    try {
      saved = normalizeCart(JSON.parse(window.localStorage.getItem(storageKey) ?? "[]"));
    } catch { /* Local storage may be unavailable in the in-app browser. */ }
    setItems(saved);
    setLoadedKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    if (loadedKey !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(items));
    } catch { /* Keep the cart in memory while this page is open. */ }
  }, [items, loadedKey, storageKey]);

  return {
    items: loadedKey === storageKey ? items : [],
    ready: loadedKey === storageKey,
    add: (variantId: string) => setItems((current) => addItem(current, variantId)),
    change: (variantId: string, quantity: number) =>
      setItems((current) => changeQuantity(current, variantId, quantity)),
  };
}
