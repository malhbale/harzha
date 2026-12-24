import { randomUUID } from "node:crypto";
import type { Product, ProductAttribute, ProductVariant } from "@/shared/model/product";

type ProductData = Pick<Product, "options" | "attributes" | "variants">;
export const staleProduct = "Товар изменился. Обновите страницу и заново откройте редактор.";

const normalize = (value: string) => value.trim().replace(/\s+/gu, " ");
const key = (value: string) => normalize(value).toLocaleLowerCase("ru");

function readAttributes(raw: FormDataEntryValue | null, names: string[]): ProductAttribute[] | string {
  const error = "Укажите название и значение каждой характеристики. Лишнюю строку можно удалить.";
  if (typeof raw !== "string" || raw.length > 20000) return error;
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return error; }
  if (!Array.isArray(input) || input.length > 15) return "Можно добавить до 15 характеристик.";
  const attributes: ProductAttribute[] = [];
  const used = new Set(names.map(key));
  for (const field of input) {
    if (!field || typeof field.name !== "string" || typeof field.value !== "string" ||
        (field.unit !== undefined && typeof field.unit !== "string")) return error;
    const name = normalize(field.name), value = normalize(field.value), unit = normalize(field.unit ?? "");
    if (!name || name.length > 40 || !value || value.length > 120 || unit.length > 12) return error;
    if (used.has(key(name))) return "Названия характеристик и параметров выбора не должны повторяться.";
    used.add(key(name));
    attributes.push({ name, value, ...(unit && { unit }) });
  }
  return attributes;
}

// A simple listing still needs an addressable cart line. Never infer intent from
// the words in a legacy colour/size pair, even if they look like old defaults.
export function productData(form: FormData, old?: Product): ProductData | string {
  const mode = form.get("productMode");
  if (form.getAll("productMode").length > 1 || (mode !== null && mode !== "simple" && mode !== "clothing")) {
    return "Проверьте параметры товара.";
  }
  if (mode === null && (old?.options || old?.attributes || form.has("attributes"))) return staleProduct;
  const attributes = mode === null ? [] : readAttributes(form.get("attributes"), mode === "simple" ? [] : ["Цвет", "Размер"]);
  if (typeof attributes === "string") return attributes;
  const properties = attributes.length ? { attributes } : {};
  const stock = new Set(form.getAll("stock"));
  if (mode === "simple") {
    if (form.has("color") || form.has("size") || form.has("swatch") || [...stock].some(i => i !== "0")) {
      return "Для товара без выбора укажите только наличие.";
    }
    const position = old?.variants[0];
    if (old && (old.variants.length !== 1 || (old.options === undefined && form.get("convertVariantId") !== position?.id))) {
      return staleProduct;
    }
    return { ...properties, options: [], variants: [{ id: position?.id ?? randomUUID(), inStock: stock.has("0") }] };
  }

  const colors = form.getAll("color"), sizes = form.getAll("size"), swatches = form.getAll("swatch");
  if (!colors.length || colors.length > 100 || sizes.length !== colors.length) return "Нужно от 1 до 100 вариантов.";
  if (swatches.length && swatches.length !== colors.length) return "Укажите образец для каждого цвета или оставьте поле пустым.";
  const seen = new Set<string>();
  const variants: ProductVariant[] = [];
  for (const [i, colorValue] of colors.entries()) {
    const sizeValue = sizes[i];
    const swatchValue = swatches[i];
    if (typeof colorValue !== "string" || typeof sizeValue !== "string") return "Проверьте цвета и размеры.";
    if (swatchValue !== undefined && (typeof swatchValue !== "string" || (swatchValue !== "" && !/^#[0-9a-f]{6}$/i.test(swatchValue)))) {
      return "Укажите образец цвета в формате #RRGGBB.";
    }
    const color = colorValue.trim(), size = sizeValue.trim();
    const combination = JSON.stringify([color, size]).toLowerCase();
    if (!color || !size || color.length > 40 || size.length > 24 || size.toLowerCase() === "все" || seen.has(combination)) {
      return "Проверьте цвета и размеры. Варианты не должны повторяться.";
    }
    seen.add(combination);
    const match = old?.variants.find(v => v.color?.toLowerCase() === color.toLowerCase() && v.size?.toLowerCase() === size.toLowerCase());
    const swatch = swatchValue ?? match?.swatch;
    variants.push({ color, size, inStock: stock.has(String(i)), id: match?.id ?? randomUUID(), ...(swatch ? { swatch } : {}) });
  }
  return { ...properties, variants };
}
