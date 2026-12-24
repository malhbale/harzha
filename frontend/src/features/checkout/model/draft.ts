import type { CartItem } from "@/entities/cart";
import type { Product } from "@/entities/product";
import { formatRubles } from "../../../shared/lib/money.ts";
import { variantLabel, variantPrice } from "../../../shared/model/product.ts";

export function formatOrderLine(title: string, sku: string, selection: string, quantity: number, priceKopecks: number) {
  const details = [title, sku ? `арт. ${sku}` : "", selection].filter(Boolean).join(", ");
  return `${details} — ${quantity} шт. × ${formatRubles(priceKopecks)}`;
}

export function prepareDraft(items: CartItem[], products: Product[]) {
  const lines = [];
  const unavailable: string[] = [];
  for (const item of items) {
    const product = products.find((candidate) => candidate.variants.some((variant) => variant.id === item.variantId));
    const variant = product?.variants.find((candidate) => candidate.id === item.variantId);
    if (!product || !variant || !variant.inStock || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10) {
      unavailable.push(item.variantId);
      continue;
    }
    const priceKopecks = variantPrice(product, variant);
    lines.push({
      product,
      variantId: variant.id,
      title: product.title,
      sku: product.sku,
      color: variant.color,
      size: variant.size,
      selection: variantLabel(product, variant, ", "),
      quantity: item.quantity,
      priceKopecks,
      subtotalKopecks: priceKopecks * item.quantity,
    });
  }
  const totalKopecks = lines.reduce((total, line) => total + line.subtotalKopecks, 0);
  const message = [
    "Здравствуйте! Хочу заказать:",
    "",
    ...lines.map((line, index) =>
      `${index + 1}. ${formatOrderLine(line.title, line.sku, line.selection, line.quantity, line.priceKopecks)}`),
    "",
    `Итого: ${formatRubles(totalKopecks)}`,
    "Подтвердите, пожалуйста, наличие и условия доставки.",
  ].join("\n");
  return { lines, unavailable, totalKopecks, message, canPrepare: lines.length > 0 && unavailable.length === 0 };
}
