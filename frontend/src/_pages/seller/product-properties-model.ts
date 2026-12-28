import type { Listing } from "@/entities/seller";
import { normalizeText, propertyKey, type ProductAttribute } from "../../shared/model/product.ts";
import type { PropertyListEntry } from "./product-property-list.ts";

export const MAX_PROPERTIES = 15;
export const PROPERTY_LENGTHS = { name: 40, value: 120, unit: 12 };
export type PropertyDraft = ProductAttribute & { key: number };

type PropertyDefinition = Pick<ProductAttribute, "name" | "unit">;
type Candidate = PropertyDefinition & { uses: number };
type PropertySource = Pick<Listing, "category" | "attributes">;

export function propertySuggestions(items: readonly PropertySource[], category: string,
  properties: readonly PropertyDefinition[], optionNames: readonly string[]) {
  const taken = new Set([...properties.map(property => property.name), ...optionNames].map(propertyKey));
  const inCategory = new Map<string, Candidate>();
  const inShop = new Map<string, Candidate>();

  for (const item of items) {
    const source = category && item.category === category ? inCategory : inShop;
    const counted = new Set<string>();
    for (const property of item.attributes ?? []) {
      const name = normalizeText(property.name);
      const key = propertyKey(name);
      if (!key || name.length > PROPERTY_LENGTHS.name || taken.has(key)) continue;
      const unit = normalizeText(property.unit ?? "");
      const reusableUnit = unit.length <= PROPERTY_LENGTHS.unit ? unit || undefined : undefined;
      const candidate = source.get(key);
      if (candidate) {
        if (!counted.has(key)) candidate.uses += 1;
        if (candidate.unit !== reusableUnit) candidate.unit = undefined;
      } else {
        source.set(key, { name, unit: reusableUnit, uses: 1 });
      }
      counted.add(key);
    }
  }

  function ranked(candidates: Candidate[]): PropertyDefinition[] {
    return candidates.sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name, "ru"))
      .map(definition);
  }

  function definition({ name, unit }: Candidate): PropertyDefinition {
    return { name, ...(unit && { unit }) };
  }

  return {
    category: ranked([...inCategory.values()]),
    categoryBatch: [...inCategory.values()].map(definition),
    shop: ranked([...inShop].filter(([key]) => !inCategory.has(key)).map(([, candidate]) => candidate)),
  };
}

export function moveProperty<T>(properties: T[], index: number, step: -1 | 1) {
  const nextIndex = index + step;
  if (index < 0 || index >= properties.length || nextIndex < 0 || nextIndex >= properties.length) return properties;
  const next = [...properties];
  [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
  return next;
}

export function applyPropertyList(properties: PropertyDraft[], rows: readonly PropertyListEntry[], nextKey: () => number) {
  const next = [...properties];
  const applied: number[] = [];
  for (const { property, index } of rows) {
    if (index === undefined) {
      const key = nextKey();
      next.push({ ...property, key });
      applied.push(key);
    } else if (properties[index]) {
      const { key } = properties[index];
      next[index] = { ...property, key };
      applied.push(key);
    }
  }
  return { properties: next, applied };
}

export function propertyErrors(properties: readonly ProductAttribute[], optionNames: readonly string[]) {
  const options = new Set(optionNames.map(propertyKey));
  const names = new Set<string>();

  return properties.map((property, index) => {
    const name = normalizeText(property.name);
    const key = propertyKey(name);
    const value = normalizeText(property.value);
    const unit = normalizeText(property.unit ?? "");
    let nameError: string | undefined;
    if (index >= MAX_PROPERTIES) nameError = "Можно добавить до 15 характеристик. Удалите лишнюю строку.";
    else if (!key) nameError = "Введите название.";
    else if (name.length > PROPERTY_LENGTHS.name) nameError = "Сократите название до 40 символов.";
    else if (options.has(key)) nameError = "Это название уже есть в параметрах выбора.";
    else if (names.has(key)) nameError = "Характеристика с таким названием уже есть.";
    names.add(key);

    return {
      name: nameError,
      value: !value ? "Введите значение." : value.length > PROPERTY_LENGTHS.value ? "Сократите значение до 120 символов." : undefined,
      unit: unit.length > PROPERTY_LENGTHS.unit ? "Сократите единицу измерения до 12 символов." : undefined,
    };
  });
}
