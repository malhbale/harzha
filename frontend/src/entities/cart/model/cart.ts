export const MAX_QUANTITY = 10;
export const MAX_LINES = 10;

export interface CartItem {
  variantId: string;
  quantity: number;
}

export function normalizeCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  let result: CartItem[] = [];
  for (const item of value) {
    if (
      typeof item === "object" && item !== null &&
      typeof item.variantId === "string" && item.variantId.length > 0 &&
      Number.isInteger(item.quantity) && item.quantity > 0
    ) {
      result = addItem(result, item.variantId, item.quantity);
    }
  }
  return result;
}

export function addItem(items: CartItem[], variantId: string, quantity = 1): CartItem[] {
  if (!variantId || !Number.isInteger(quantity) || quantity <= 0) return items;
  const existing = items.find((item) => item.variantId === variantId);
  if (existing) {
    return items.map((item) => item.variantId === variantId
      ? { ...item, quantity: Math.min(MAX_QUANTITY, item.quantity + quantity) }
      : item);
  }
  if (items.length >= MAX_LINES) return items;
  return [...items, { variantId, quantity: Math.min(quantity, MAX_QUANTITY) }];
}

export function changeQuantity(items: CartItem[], variantId: string, quantity: number): CartItem[] {
  if (!Number.isInteger(quantity)) return items;
  if (quantity <= 0) return items.filter((item) => item.variantId !== variantId);
  return items.map((item) => item.variantId === variantId
    ? { ...item, quantity: Math.min(MAX_QUANTITY, quantity) }
    : item);
}
