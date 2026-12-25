import type { Listing } from "@/entities/seller";
import { variantProperties } from "../../shared/model/product.ts";
import { matchesField, matchesSku, matchesText, productSearchTerms } from "../../shared/model/product-search.ts";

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

// Sellers must be able to find a sold-out combination to restock it.
export function searchListing(item: Listing, query: string) {
  if (!query.trim()) return true;
  const text = [item.title, item.description, item.category].join(" ");
  const choices = item.variants.map(variant => variantProperties(item, variant));
  const terms = productSearchTerms(item, query, text).filter(term => {
    if (choices.some(fields => fields.some(field => matchesField(field, term)))) return true;
    return !matchesText(text, term) && !matchesSku(item.sku ?? "", term) &&
      !item.attributes?.some(field => matchesField(field, term));
  });
  return !terms.length || choices.some(fields =>
    terms.every(term => fields.some(field => matchesField(field, term))));
}

// A category rename updates the listing JSON and therefore its revision.
// Only adopt that revision if the rest of the open product is unchanged.
export function afterCategoryRename(original: Listing, updated: Listing | undefined, name: string) {
  if (!updated || updated.category !== name) return original;
  const expected = { ...original, category: name, revision: updated.revision };
  return JSON.stringify(expected) === JSON.stringify(updated) ? updated : original;
}
