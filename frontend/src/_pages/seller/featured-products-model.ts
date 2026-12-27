import { propertyKey, type Product } from "../../shared/model/product.ts";

const searchKey = (text: string) => propertyKey(text).replaceAll("ё", "е");

export function searchFeaturedProducts(products: Product[], query: string) {
  const search = searchKey(query);
  if (!search) return products;
  const words = search.split(" ");
  return products.filter(product => {
    const text = searchKey([product.title, product.sku, product.category].join(" "));
    return words.every(word => text.includes(word));
  });
}

export function moveFeaturedProduct(ids: string[], index: number, direction: -1 | 1) {
  const destination = index + direction;
  if (index < 0 || index >= ids.length || destination < 0 || destination >= ids.length) return ids;
  const next = [...ids];
  next[index] = ids[destination];
  next[destination] = ids[index];
  return next;
}
