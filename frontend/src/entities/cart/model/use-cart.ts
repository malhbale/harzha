"use client";

import { useStoredList } from "@/shared/lib/use-stored-list";
import { addItem, changeQuantity, normalizeCart, replaceVariant } from "./cart";

export function useCart(shopSlug: string, persist = true) {
  const { items, ready, revision, isCurrent, update } = useStoredList(
    "harzha.cart." + shopSlug, persist, normalizeCart,
  );
  return {
    items, ready, revision, isCurrent,
    add: (variantId: string) => update(current => addItem(current, variantId)),
    change: (variantId: string, delta: 1 | -1 | "remove") => update(current => {
      const item = current.find(row => row.variantId === variantId);
      if (!item) return current;
      return changeQuantity(current, variantId, delta === "remove" ? 0 : item.quantity + delta);
    }),
    replaceVariant: (oldId: string, newId: string) => update(current => replaceVariant(current, oldId, newId)),
  };
}
