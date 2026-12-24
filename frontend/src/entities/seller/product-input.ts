import { randomUUID } from "node:crypto";
import { parsePrice } from "../../shared/lib/money.ts";
import { normalizeText as normalize, propertyKey as key } from "../../shared/model/product.ts";
import { configuredSelection } from "./product-options.ts";
import type { Product, ProductAttribute, ProductVariant } from "@/shared/model/product";

type ProductData = Pick<Product, "options" | "attributes" | "variants">;
export const staleProduct = "Товар изменился. Обновите страницу и заново откройте редактор.";

function readAttributes(raw: FormDataEntryValue | null, names: string[]): ProductAttribute[] | string {
  const error = "Укажите название и значение каждой характеристики. Лишнюю строку можно удалить.";
  if (typeof raw !== "string" || raw.length > 20000) return error;
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return error; }
  if (!Array.isArray(input) || input.length > 15) return "Можно добавить до 15 характеристик.";
  const attributes: ProductAttribute[] = [];
  const used = new Set(names.map(key));
  for (const field of input) {
    if (!field || Object.keys(field).some(k => !["name", "unit", "value"].includes(k)) || typeof field.name !== "string" || typeof field.value !== "string" ||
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
  if (form.getAll("productMode").length > 1 || form.getAll("attributes").length > 1 ||
      (mode !== null && mode !== "simple" && mode !== "clothing" && mode !== "options")) {
    return "Проверьте параметры товара.";
  }
  if (mode === null && (old?.options || old?.attributes || form.has("attributes"))) return staleProduct;
  if (mode === "options") {
    if (["color", "size", "stock", "swatch", "variantPrice", "convertVariantId"].some(k => form.has(k))) {
      return "Укажите сочетания в списке вариантов.";
    }
    const data = configuredSelection(form, old);
    if (typeof data === "string") return data;
    const attributes = readAttributes(form.get("attributes"), data.options.map(option => option.name));
    if (typeof attributes === "string") return attributes;
    return { ...data, ...(attributes.length > 0 && { attributes }) };
  }
  if (form.has("options") || form.has("variants") || (old?.options?.length && mode !== "simple")) return staleProduct;
  const attributes = mode === null ? [] : readAttributes(form.get("attributes"), mode === "simple" ? [] : ["Цвет", "Размер"]);
  if (typeof attributes === "string") return attributes;
  const properties = attributes.length ? { attributes } : {};
  const stock = new Set(form.getAll("stock"));
  if (mode === "simple") {
    if (form.has("color") || form.has("size") || form.has("swatch") || form.has("variantPrice") || [...stock].some(i => i !== "0")) {
      return "Для товара без выбора укажите только наличие.";
    }
    const position = old?.variants[0];
    if (old && (old.variants.length !== 1 || (old.options?.length !== 0 && form.get("convertVariantId") !== position?.id))) {
      return staleProduct;
    }
    // Removing real option axes changes what a cart line refers to. The explicit
    // old colour/size placeholder conversion is the sole compatibility exception.
    const id = old?.options?.length ? randomUUID() : position?.id ?? randomUUID();
    return { ...properties, options: [], variants: [{ id, inStock: stock.has("0") }] };
  }

  const colors = form.getAll("color"), sizes = form.getAll("size"), swatches = form.getAll("swatch");
  if (!colors.length || colors.length > 100 || sizes.length !== colors.length) return "Нужно от 1 до 100 вариантов.";
  if (swatches.length && swatches.length !== colors.length) return "Укажите образец для каждого цвета или оставьте поле пустым.";
  const prices = form.getAll("variantPrice");
  if (prices.length && prices.length !== colors.length) return "Проверьте цены всех вариантов.";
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
    const price = prices[i];
    if (price !== undefined && typeof price !== "string") return "Проверьте цену варианта.";
    const priceKopecks = price === undefined ? match?.priceKopecks : parsePrice(price);
    if (price?.trim() && !priceKopecks) return `Вариант ${i + 1}. Проверьте цену или оставьте поле пустым.`;
    variants.push({
      color, size, inStock: stock.has(String(i)), id: match?.id ?? randomUUID(),
      ...(swatch && { swatch }), ...(priceKopecks && { priceKopecks }),
    });
  }
  return { ...properties, variants };
}
