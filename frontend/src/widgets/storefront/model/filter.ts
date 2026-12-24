import type { Product } from "@/entities/product";
import { propertyValue, variantProperties } from "../../../shared/model/product.ts";

const normalize = (value: string) => value.toLocaleLowerCase("ru").replaceAll("ё", "е").trim();

// The card opens on the same variant that matched the search and size filter.
export function matchingVariant(product: Product, query: string, size: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const attributes = product.attributes?.flatMap(field => [field.name, propertyValue(field)]) ?? [];
  const text = normalize([product.title, product.sku, product.description, product.category, ...attributes].join(" "));
  const variants = product.variants.filter(v => {
    if (size && (!v.inStock || v.size !== size)) return false;
    const values = normalize(variantProperties(product, v).map(propertyValue).join(" "));
    return words.every(word => text.includes(word) || values.includes(word));
  });
  return variants.find(v => v.inStock) ?? variants[0];
}

export function filterProducts(products: Product[], category: string, query: string, size: string) {
  return products.filter(product =>
    (category === "Все" || product.category === category) && matchingVariant(product, query, size)
  );
}
