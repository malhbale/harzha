import type { Listing } from "@/entities/seller";
import { isReservedCategory } from "../../shared/model/product.ts";
import type { CategoryMove } from "../../shared/model/category-move.ts";
import type { CategoryRef } from "./product-form.ts";

export type MoveDraft = {
  create: boolean;
  target?: CategoryRef;
  name: string;
  orderRevision: string;
};

const plural = new Intl.PluralRules("ru");

export function productCount(value: number) {
  const form = plural.select(value);
  return value + (form === "one" ? " товар" : form === "few" ? " товара" : " товаров");
}

export function changedFields(before: Listing, after: Listing) {
  const fields: string[] = [];
  if (before.title !== after.title) fields.push("название");
  if (before.category !== after.category) fields.push("категория");
  if (before.draft !== after.draft || before.archived !== after.archived) fields.push("статус");
  if (before.priceKopecks !== after.priceKopecks) fields.push("цена");
  if (before.image !== after.image || JSON.stringify(before.gallery) !== JSON.stringify(after.gallery)) fields.push("фото");
  if (before.description !== after.description) fields.push("описание");
  if (JSON.stringify(before.attributes) !== JSON.stringify(after.attributes)) fields.push("характеристики");
  if (JSON.stringify(before.variants) !== JSON.stringify(after.variants) || JSON.stringify(before.options) !== JSON.stringify(after.options)) {
    fields.push(before.options?.length === 0 ? "наличие" : "варианты");
  }
  return fields.length ? fields.join(", ") : "версия товара";
}

// A conflict must not silently replace a selection with its newer version.
// Keep missing rows in the review until the seller explicitly acknowledges it.
export function inspectCategoryMove(selected: readonly Listing[], items: readonly Listing[], categories: readonly CategoryRef[],
  orderRevision: string, draft: MoveDraft) {
  const byId = new Map(items.map(item => [item.id, item]));
  const changes = selected.flatMap(before => {
    const after = byId.get(before.id);
    return after && after.revision === before.revision ? [] : [{ before, after }];
  });
  const retained = selected.flatMap(item => byId.get(item.id) ?? []);
  const target = draft.create ? undefined : draft.target;
  const targetChanged = !!target && !categories.some(ref => ref.id === target.id && ref.revision === target.revision);
  const orderChanged = draft.create && orderRevision !== draft.orderRevision;
  const conflict = changes.length > 0 || targetChanged || orderChanged;

  const name = draft.create ? draft.name.trim() : target?.name;
  const duplicate = draft.create && name ? categories.find(ref => ref.name.toLowerCase() === name.toLowerCase()) : undefined;
  const problem = name && isReservedCategory(name) ? "Название «Все» занято фильтром витрины."
    : duplicate ? "Такая категория уже есть."
    : draft.create && draft.name && !name ? "Введите название категории." : undefined;
  const same = target ? selected.filter(row => row.category === target.name).length : 0;
  const count = selected.length - same;
  // A retry can meet a transfer that finished before the connection dropped.
  // Only offer to show it when the whole selection and the exact destination
  // still exist. Never infer that this particular request made the change.
  const destination = draft.create ? duplicate : !targetChanged && !draft.name.trim() ? target : undefined;
  const alreadyThere = conflict && count && destination && destination.name === name &&
    retained.length === selected.length && retained.every(item => item.category === name)
    ? destination : undefined;

  let payload: CategoryMove | undefined;
  if (!conflict && name && !problem && count && selected.every(item => item.revision)) {
    payload = {
      items: selected.map(item => ({ id: item.id, revision: item.revision! })),
      destination: target
        ? { kind: "existing", id: target.id, revision: target.revision }
        : { kind: "create", name, categoryOrderRevision: draft.orderRevision },
    };
  }
  return { changes, retained, targetChanged, orderChanged, conflict, name, duplicate, problem, same, count, payload, alreadyThere };
}
