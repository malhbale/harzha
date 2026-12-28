import { isReservedCategory, type Product } from "../../../shared/model/product.ts";

export type PreviewAction = { kind: "edit" | "navigate"; target: "top" | "products" };

// Only tabs that have products belong in the picker. A partial ordering
// must never make a product unreachable, including in the sample preview.
export function catalogCategories(products: readonly Pick<Product, "category">[], order: readonly string[] = []) {
  const remaining = new Set(products.map(product => product.category));
  const ordered = order.filter(name => remaining.delete(name));
  return [...ordered, ...remaining].filter(name => !isReservedCategory(name));
}

// Keep the seller's order as the default. Explicit customer sorting is
// applied to the filtered result and uses the selected variants' prices.
export function featuredFirst<T extends Pick<Product, "id">>(products: T[], featured: readonly string[] = []) {
  if (!featured.length) return products;
  const pinned = new Set(featured);
  const leading = Array.from(pinned).flatMap(id => products.find(product => product.id === id) ?? []);
  return [...leading, ...products.filter(product => !pinned.has(product.id))];
}
