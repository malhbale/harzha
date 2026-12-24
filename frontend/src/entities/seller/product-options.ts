import { randomUUID } from "node:crypto";
import { parsePrice } from "../../shared/lib/money.ts";
import { normalizeText, propertyKey, valueKey } from "../../shared/model/product.ts";
import type { Product, ProductOption, ProductVariant } from "@/shared/model/product";

type Selection = Pick<Product, "options" | "variants">;
type Input = Record<string, unknown>;

function rows(form: FormData, name: string, maximum: number): Input[] | undefined {
  const values = form.getAll(name);
  if (values.length !== 1 || typeof values[0] !== "string" || values[0].length > maximum) return;
  let input: unknown;
  try { input = JSON.parse(values[0]); } catch { return; }
  if (Array.isArray(input) && input.every(row => row && typeof row === "object" && !Array.isArray(row))) {
    return input;
  }
}

// Display order is editable. Identity depends on the same set of option/value
// pairs, never on a row number, price, or an identifier supplied by a buyer.
function combination(options: ProductOption[], valueIds: string[]) {
  return JSON.stringify(options.map((option, i) => [option.id, valueIds[i]]).sort(([a], [b]) => a.localeCompare(b)));
}

export function configuredSelection(form: FormData, old?: Product): Required<Selection> | string {
  const axes = rows(form, "options", 4096);
  const variants = rows(form, "variants", 250000);
  if (!axes?.length || axes.length > 4) return "Укажите от 1 до 4 параметров выбора.";
  if (!variants?.length || variants.length > 100) return "Укажите от 1 до 100 сочетаний.";
  const options: ProductOption[] = [];
  const previous = new Map(old?.options?.map(option => [option.id, option]));
  for (const [i, field] of axes.entries()) {
    const error = `Параметр ${i + 1}. Проверьте название и единицу измерения.`;
    if (Object.keys(field).some(k => !["name", "unit", "id"].includes(k)) ||
        typeof field.name !== "string" || (field.unit !== undefined && typeof field.unit !== "string")) return error;
    const name = normalizeText(field.name);
    const unit = normalizeText(field.unit ?? "");
    if (!name || name.length > 40 || unit.length > 12) return error;
    if (options.some(option => propertyKey(option.name) === propertyKey(name))) {
      return `Параметр ${i + 1}. Названия не должны повторяться.`;
    }
    const id = field.id ?? randomUUID();
    if (typeof id !== "string" || (field.id !== undefined && !previous.has(id)) || options.some(option => option.id === id)) {
      return "Проверьте параметры выбора. Обновите страницу, если товар менялся в другой вкладке.";
    }
    options.push({ id, name, ...(unit && { unit }), values: [] });
  }

  const oldCombinations = new Map<string, string>();
  if (old?.options?.length) {
    for (const row of old.variants) {
      if (row.valueIds?.length === old.options.length) {
        oldCombinations.set(combination(old.options, row.valueIds), row.id);
      }
    }
  }
  const seen = new Set<string>();
  const result: ProductVariant[] = [];
  const hasColor = options.some(option => propertyKey(option.name) === "цвет");
  for (const [i, row] of variants.entries()) {
    const prefix = `Сочетание ${i + 1}. `;
    if (Object.keys(row).some(k => !["values", "inStock", "price", "swatch"].includes(k)) ||
        !Array.isArray(row.values) || row.values.length !== options.length || typeof row.inStock !== "boolean") {
      return prefix + "Проверьте значения и наличие.";
    }
    const valueIds: string[] = [];
    for (const [j, option] of options.entries()) {
      const raw = row.values[j];
      const value = typeof raw === "string" ? normalizeText(raw) : "";
      if (!value || value.length > 64) return prefix + `Укажите «${option.name}» до 64 символов.`;
      const key = valueKey(value);
      let stored = option.values.find(entry => valueKey(entry.value) === key);
      if (!stored) {
        const before = previous.get(option.id);
        const match = before && before.unit === option.unit
          ? before.values.find(entry => valueKey(entry.value) === key) : undefined;
        stored = { id: match?.id ?? randomUUID(), value };
        option.values.push(stored);
      }
      valueIds.push(stored.id);
    }
    const identity = combination(options, valueIds);
    if (seen.has(identity)) return prefix + "Такой вариант уже есть. Измените значение или удалите строку.";
    seen.add(identity);
    const price = typeof row.price === "string" ? row.price.trim() : "";
    const priceKopecks = parsePrice(price);
    if ((row.price !== undefined && typeof row.price !== "string") || (price && !priceKopecks)) {
      return prefix + "Проверьте цену в рублях или оставьте поле пустым.";
    }
    const swatch = row.swatch;
    if (swatch !== undefined && (typeof swatch !== "string" || (swatch && (!hasColor || !/^#[0-9a-f]{6}$/i.test(swatch))))) {
      return prefix + "Образец доступен для цвета. Укажите его в формате #RRGGBB.";
    }
    result.push({
      id: oldCombinations.get(identity) ?? randomUUID(), valueIds, inStock: row.inStock,
      ...(priceKopecks && { priceKopecks }), ...(swatch && { swatch }),
    });
  }
  return { options, variants: result };
}

export function copySelection(source: Product): Selection {
  const ids = new Map<string, string>();
  const options = source.options?.map(option => ({
    ...option, id: randomUUID(),
    values: option.values.map(entry => {
      const id = randomUUID();
      ids.set(entry.id, id);
      return { id, value: entry.value };
    }),
  }));
  const variants = source.variants.map(row => ({
    ...row, id: randomUUID(),
    ...(row.valueIds && { valueIds: row.valueIds.map(id => ids.get(id)!) }),
  }));
  return { ...(options && { options }), variants };
}
