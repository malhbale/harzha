import type { Product } from "@/shared/model/product";

// Keep the seller's order as the default. Explicit customer sorting is
// applied to the filtered result and uses the selected variants' prices.
export function featuredFirst<T extends Pick<Product, "id">>(products: T[], featured: readonly string[] = []) {
  if (!featured.length) return products;
  const pinned = new Set(featured);
  const leading = Array.from(pinned).flatMap(id => products.find(product => product.id === id) ?? []);
  return [...leading, ...products.filter(product => !pinned.has(product.id))];
}
