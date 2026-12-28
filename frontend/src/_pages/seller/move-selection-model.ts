import type { Listing } from "../../entities/seller/index.ts";
import { MAX_CATEGORY_MOVE } from "../../shared/model/category-move.ts";

export function changeMoveSelection(selected: Listing[], items: Listing[], checked: boolean) {
  if (!checked) {
    const removing = new Set(items.map(item => item.id));
    return selected.filter(item => !removing.has(item.id));
  }

  const ids = new Set(selected.map(item => item.id));
  const next = [...selected];
  for (const item of items) {
    if (ids.has(item.id)) continue;
    if (next.length >= MAX_CATEGORY_MOVE) return selected;
    next.push(structuredClone(item));
    ids.add(item.id);
  }
  return next;
}

export function movePageAction(pageSize: number, pickedOnPage: number, remaining: number) {
  if (!pageSize) return;
  if (pickedOnPage === pageSize || (pickedOnPage > 0 && !remaining)) return "clear";
  return pageSize - pickedOnPage <= remaining ? "select" : "manual";
}
