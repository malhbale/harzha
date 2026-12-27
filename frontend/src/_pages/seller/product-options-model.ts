import type { Listing } from "@/entities/seller";
import { parsePrice } from "../../shared/lib/money.ts";
import { normalizeText, propertyKey, valueKey, type ProductAttribute } from "../../shared/model/product.ts";

export type OptionDraft = { key: string; id?: string; name: string; unit: string };
export type CombinationDraft = { key: string; values: string[]; price: string; inStock: boolean; swatch: string };
export type OptionsDraft = { options: OptionDraft[]; variants: CombinationDraft[] };

export const MAX_OPTIONS = 4;
export const MAX_COMBINATIONS = 100;
export const MAX_OPTION_VALUE = 64;
export const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export const quickOptions = {
  "Вес": { name: "Вес", unit: "г" },
  "Объём": { name: "Объём", unit: "мл" },
  "Цвет": { name: "Цвет", unit: "" },
  "Формат": { name: "Формат", unit: "" },
  "Свой параметр": { name: "", unit: "" },
} satisfies Record<string, Pick<OptionDraft, "name" | "unit">>;

export const templates = {
  "Кофе": [{ name: "Вес", unit: "г" }, { name: "Помол", unit: "" }],
  "Ноутбук": [{ name: "Память", unit: "ГБ" }, { name: "Накопитель", unit: "" }],
  "Одежда": [{ name: "Цвет", unit: "" }, { name: "Размер", unit: "" }],
} satisfies Record<string, Pick<OptionDraft, "name" | "unit">[]>;

export const hasColorOption = (options: OptionDraft[]) => options.some(option => propertyKey(option.name) === "цвет");

export function newCombination(key: string, count: number, inStock = true): CombinationDraft {
  return { key, values: Array<string>(count).fill(""), price: "", inStock, swatch: "" };
}

export function combinationKey(values: string[], count: number) {
  const keys = values.map(valueKey);
  return keys.length === count && keys.every(Boolean) ? JSON.stringify(keys) : undefined;
}

export function optionsDraft(item: Listing | null, inStock: boolean): OptionsDraft {
  const savedOptions = item?.options;
  if (!item || !savedOptions?.length) {
    return {
      options: [{ key: "first-option", name: "", unit: "" }],
      variants: [newCombination("first-variant", 1, inStock)],
    };
  }
  return {
    options: savedOptions.map(({ id, name, unit }) => ({ key: id, id, name, unit: unit ?? "" })),
    variants: item.variants.map(variant => ({
      key: variant.id,
      values: savedOptions.map((option, index) => option.values.find(value => value.id === variant.valueIds?.[index])?.value ?? ""),
      price: variant.priceKopecks === undefined ? "" : String(variant.priceKopecks / 100),
      inStock: variant.inStock,
      swatch: variant.swatch ?? "",
    })),
  };
}

export function optionValueNames({ options, variants }: OptionsDraft) {
  return options.map((_, index) => {
    const names = new Map<string, string>();
    for (const variant of variants) {
      const value = normalizeText(variant.values[index] ?? "");
      const key = valueKey(value);
      if (key && !names.has(key)) names.set(key, value);
    }
    return names;
  });
}

export function draftValues(options: OptionDraft[], variant: CombinationDraft, names: Map<string, string>[]): ProductAttribute[] {
  return options.flatMap((option, index) => {
    const name = normalizeText(option.name);
    const value = names[index].get(valueKey(variant.values[index] ?? ""));
    const unit = normalizeText(option.unit);
    return name && value ? [{ name, value, ...(unit && { unit }) }] : [];
  });
}

export function optionsFormData(form: FormData, draft: OptionsDraft) {
  form.set("options", JSON.stringify(draft.options.map(({ id, name, unit }) => ({
    id, name: normalizeText(name), unit: normalizeText(unit) || undefined,
  }))));
  const color = hasColorOption(draft.options);
  form.set("variants", JSON.stringify(draft.variants.map(({ values, price, inStock, swatch }) => ({
    values: values.map(normalizeText), price: price.trim() || undefined, inStock,
    swatch: color ? swatch.trim() || undefined : undefined,
  }))));
}

export function validateOptions({ options, variants }: OptionsDraft, attributes: ProductAttribute[]) {
  const attributesNames = new Set(attributes.map(attribute => propertyKey(attribute.name)));
  const names = new Set<string>();
  const fields = options.map(option => {
    const name = propertyKey(option.name);
    const error = !name ? "Введите название параметра." : names.has(name) ? "Такой параметр уже есть."
      : attributesNames.has(name) ? "Это название уже есть в характеристиках карточки." : undefined;
    names.add(name);
    return error;
  });
  const combinations = new Set<string>();
  const color = hasColorOption(options);
  const rows = variants.map(variant => {
    const key = combinationKey(variant.values, options.length);
    const duplicate = key && combinations.has(key);
    if (key) combinations.add(key);
    return {
      values: options.map((_, index) => {
        const value = normalizeText(variant.values[index] ?? "");
        return !value ? "Введите значение." : value.length > MAX_OPTION_VALUE ? `Введите до ${MAX_OPTION_VALUE} символов.` : undefined;
      }),
      price: variant.price.trim() && parsePrice(variant.price) === undefined ? "Введите цену, например 850,50." : undefined,
      swatch: color && variant.swatch.trim() && !HEX_COLOR.test(variant.swatch.trim()) ? "Введите цвет в формате #RRGGBB." : undefined,
      duplicate: duplicate ? "Такое сочетание уже есть." : undefined,
    };
  });
  return { fields, rows, valid: variants.length <= MAX_COMBINATIONS && !fields.some(Boolean) && rows.every(row =>
    !row.values.some(Boolean) && !row.price && !row.swatch && !row.duplicate) };
}
