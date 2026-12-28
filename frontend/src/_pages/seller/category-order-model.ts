import { isReservedCategory } from "../../shared/model/product.ts";

export function reconcileCategoryOrder(preferredIds: readonly string[], currentIds: readonly string[]) {
  const current = new Set(currentIds);
  const ordered = new Set(preferredIds.filter(id => current.has(id)));
  for (const id of current) ordered.add(id);
  return [...ordered];
}

export function sameCategoryOrder(first: readonly string[], second: readonly string[]) {
  return first.length === second.length && first.every((id, index) => id === second[index]);
}

export function moveCategory(ids: string[], id: string, position: number) {
  const previous = ids.indexOf(id);
  if (previous < 0 || previous === position || position < 0 || position >= ids.length) return ids;
  const next = [...ids];
  next.splice(previous, 1);
  next.splice(position, 0, id);
  return next;
}

export function visibleCategoryCounts(items: readonly { category: string; archived: boolean; draft: boolean }[]) {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (!item.archived && !item.draft) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }
  return counts;
}

export function previewCategoryTabs(ids: readonly string[], names: ReadonlyMap<string, string>, visible: ReadonlyMap<string, number>) {
  const tabs = ids.filter(id => {
    const name = names.get(id);
    return name !== undefined && !isReservedCategory(name) && visible.has(name);
  });
  return tabs.length >= 2 ? tabs : [];
}
