export interface ProductVariant {
  id: string;
  size: string;
  color: string;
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
  variants: ProductVariant[];
}
