import type { Appearance } from "@/shared/model/appearance";
import type { Shop } from "@/entities/shop";
import type { Product } from "@/entities/product";
import { DemoStorefront } from "./demo-storefront";
import { featuredFirst, type PreviewAction } from "../model/presentation";

// Pick the more legible foreground using the relative luminance of the seller's colour.
function darkBackground(hex: string) {
  const [r, g, b] = [1, 3, 5].map(start => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.179;
}

type Props = {
  shop: Shop;
  products: Product[];
  categoryOrder?: string[];
  appearance: Appearance;
  preview?: boolean;
  previewAction?: PreviewAction;
  unpublished?: boolean;
};

export function Storefront(props: Props) {
  const initialTheme = darkBackground(props.appearance.background) ? "dark" : "light";
  const products = featuredFirst(props.products, props.appearance.presentation?.featured);
  return <DemoStorefront {...props} products={products} initialTheme={initialTheme} />;
}
