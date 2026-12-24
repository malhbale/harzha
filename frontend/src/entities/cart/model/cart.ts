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

export function replaceVariant(items: CartItem[], oldId: string, newId: string): CartItem[] {
  if (oldId === newId || !newId.trim() || newId.length > 128) return items;
  const source = items.find((item) => item.variantId === oldId);
  if (!source) return items;
  const destination = items.find((item) => item.variantId === newId);
  if (!destination) {
    return items.map((item) => item === source ? { ...item, variantId: newId } : item);
  }
  const quantity = source.quantity + destination.quantity;
  if (quantity > MAX_QUANTITY) return items;
  return items.filter((item) => item !== source).map((item) => item === destination ? { ...item, quantity } : item);
}

// Incoming checkout data is rejected as a whole, never repaired like a local cache.
export function isCheckoutCart(value: unknown): value is CartItem[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_LINES) return false;
  const ids = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Object.keys(item).length !== 2 ||
      typeof item.variantId !== "string" || !item.variantId.trim() || item.variantId.length > 128 ||
      ids.has(item.variantId) || !Number.isInteger(item.quantity) ||
      item.quantity < 1 || item.quantity > MAX_QUANTITY) return false;
    ids.add(item.variantId);
  }
  return true;
}
