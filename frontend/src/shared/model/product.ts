export interface ProductOption {
  name: string;
  unit?: string;
}

export interface ProductAttribute extends ProductOption {
  value: string;
}

export interface ProductVariant {
  id: string;
  size?: string;
  color?: string;
  swatch?: string;
  inStock: boolean;
}

export interface Product {
  id: string;
  sku: string;
  title: string;
  description: string;
  category: string;
  priceKopecks: number;
  tone: string;
  image?: string;
  gallery?: string[];
  /** Omitted on legacy colour/size listings. An empty list means no buyer choice. */
  options?: ProductOption[];
  attributes?: ProductAttribute[];
  variants: ProductVariant[];
}

export function propertyValue(property: ProductAttribute) {
  return [property.value, property.unit].filter(Boolean).join(" ");
}

export function variantProperties(product: Product, variant: ProductVariant): ProductAttribute[] {
  if (product.options) return [];
  return [
    { name: "Цвет", value: variant.color ?? "" },
    { name: "Размер", value: variant.size ?? "" },
  ].filter(property => property.value);
}

export function variantLabel(product: Product, variant: ProductVariant, separator = " / ") {
  return variantProperties(product, variant).map(propertyValue).join(separator);
}
