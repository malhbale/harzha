import type { CartItem } from "@/entities/cart";
import type { Product } from "@/entities/product";
import { formatRubles } from "../../../shared/lib/money.ts";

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
    lines.push({
      product,
      variantId: variant.id,
      title: product.title,
      sku: product.sku,
      color: variant.color,
      size: variant.size,
      quantity: item.quantity,
      priceKopecks: product.priceKopecks,
      subtotalKopecks: product.priceKopecks * item.quantity,
    });
  }
  const totalKopecks = lines.reduce((total, line) => total + line.subtotalKopecks, 0);
  const message = [
    "Здравствуйте! Хочу заказать:",
    "",
    ...lines.map((line, index) => `${index + 1}. ${line.title}, арт. ${line.sku}, ${line.color}, ${line.size} — ${line.quantity} шт. × ${formatRubles(line.priceKopecks)}`),
    "",
    `Итого: ${formatRubles(totalKopecks)}`,
    "Подтвердите, пожалуйста, наличие и условия доставки.",
  ].join("\n");
  return { lines, unavailable, totalKopecks, message, canPrepare: lines.length > 0 && unavailable.length === 0 };
}
