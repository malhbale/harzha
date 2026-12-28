import { parsePrice } from "../../shared/lib/money.ts";
import { isReservedCategory } from "../../shared/model/product.ts";

export type CategoryRef = { id: string; name: string; revision: string };
export type CategoryChange = { previous: string; name: string; revision: string; next?: CategoryRef };
export type CategoryRequest = { name: string; create: boolean };
export type CategoryDraft = { selected?: CategoryRef; create: boolean; custom: string };

// Only an explicit rename from this editor may update the selection automatically.
// A refreshed snapshot might contain an unrelated category with the same name.
export function afterLocalRename(draft: CategoryDraft, change: CategoryChange): CategoryDraft {
  const selected = draft.selected;
  return selected && selected.revision === change.revision && selected.id === change.next?.id
    ? { ...draft, selected: change.next } : draft;
}

export function categoryStatus({ selected, create, custom }: CategoryDraft, categories: CategoryRef[], checked: boolean) {
  if (create) {
    const key = custom.trim().toLowerCase();
    const duplicate = categories.find(category => category.name.toLowerCase() === key);
    const error = isReservedCategory(key) ? "Название «Все» занято фильтром витрины."
      : duplicate ? "Такая категория уже есть."
      : !key && checked ? "Введите название категории." : undefined;
    return { error, duplicate };
  }
  const changed = selected && !categories.some(category => category.revision === selected.revision);
  const error = changed ? `Категория «${selected.name}» изменилась. Выберите категорию заново.`
    : !selected && checked ? "Выберите или создайте категорию." : undefined;
  return { error, duplicate: undefined };
}

// The stored fallback is only used for variants without overrides. Never fill
// a missing override from another row, including when a variant is sold out.
export function defaultVariantPrice(rows: readonly { price: string }[]) {
  let minimum = Infinity;
  let price: string | undefined;
  for (const row of rows) {
    const amount = parsePrice(row.price);
    if (amount === undefined) return;
    if (amount < minimum) {
      minimum = amount;
      price = row.price.trim();
    }
  }
  return price;
}
