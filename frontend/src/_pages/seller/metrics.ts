import type { Listing } from "@/entities/seller";

export const metrics = {
  all: { title: "Всего товаров", icon: "products" },
  live: { title: "На витрине", icon: "shop" },
  draft: { title: "Черновики", icon: "file" },
  out: { title: "Нет в наличии", icon: "alert" },
  archive: { title: "В архиве", icon: "archive" },
  stock: { title: "В наличии", icon: "layers" },
} as const;

export type Mode = keyof typeof metrics;
export const modes = Object.keys(metrics) as Mode[];

export function matches(item: Listing, mode: Mode) {
  if (mode === "all") return true;
  if (item.archived || mode === "archive") return item.archived && mode === "archive";
  if (mode === "live") return !item.draft;
  if (mode === "draft") return item.draft;
  return item.variants.some(variant => variant.inStock) === (mode === "stock");
}
