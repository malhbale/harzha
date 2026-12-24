export interface ProductVariant {
  id: string;
  size: string;
  color: string;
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
  variants: ProductVariant[];
}
