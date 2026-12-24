import type { Product } from "@/entities/product";

const normalize = (value: string) => value.toLocaleLowerCase("ru").replaceAll("ё", "е").trim();

// The card opens on the same variant that matched the search and size filter.
export function matchingVariant(product: Product, query: string, size: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const text = normalize([product.title, product.sku, product.description, product.category].join(" "));
  const variants = product.variants.filter(v => {
    if (size && (!v.inStock || v.size !== size)) return false;
    const color = normalize(v.color);
    return words.every(word => text.includes(word) || color.includes(word));
  });
  return variants.find(v => v.inStock) ?? variants[0];
}

export function filterProducts(products: Product[], category: string, query: string, size: string) {
  return products.filter(product =>
    (category === "Все" || product.category === category) && matchingVariant(product, query, size)
  );
}
