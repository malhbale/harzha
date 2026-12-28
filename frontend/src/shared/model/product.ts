import { formatCompactRubles } from "../lib/money.ts";

interface PropertyDefinition {
  name: string;
  unit?: string;
}

export interface ProductOption extends PropertyDefinition {
  id: string;
  values: { id: string; value: string }[];
}

export interface ProductAttribute extends PropertyDefinition {
  value: string;
}

export interface ProductVariant {
  id: string;
  size?: string;
  color?: string;
  swatch?: string;
  inStock: boolean;
  /** One value per option, in display order. Never used as a cart key. */
  valueIds?: string[];
  /** A missing price follows the product's current base price. */
  priceKopecks?: number;
}

export interface Product {
  id: string;
  sku: string;
  title: string;
  description: string;
  category: string;
  priceKopecks: number;
  tone: string;
  image?: string;
  gallery?: string[];
  /** Omitted on legacy colour/size listings. An empty list means no buyer choice. */
  options?: ProductOption[];
  attributes?: ProductAttribute[];
  variants: ProductVariant[];
}

export const normalizeText = (raw: string) => raw.normalize("NFC").trim().replace(/\s+/gu, " ");
export const propertyKey = (raw: string) => normalizeText(raw).toLocaleLowerCase("ru");

// Older shops can still have products under the built-in all-products tab.
export const isReservedCategory = (name: string) => name.trim().toLowerCase() === "все";

// A free-form value can include its own unit. Ignore spacing before the
// suffix, but never fold the prefix of 10 мВт into 10 МВт.
export function valueKey(raw: string) {
  const text = normalizeText(raw);
  if (/^\d+\s*x+[sl]$/iu.test(text)) return propertyKey(text).replace(/\s+/gu, "");
  return /\d ?[\p{L}°%]/u.test(text)
    ? text.replace(/(\d) (?=[\p{L}°%])/gu, "$1")
    : propertyKey(text);
}

export function propertyValue(property: ProductAttribute) {
  return [property.value, property.unit].filter(Boolean).join(" ");
}

export function variantProperties(product: Product, variant: ProductVariant): ProductAttribute[] {
  if (product.options) {
    return product.options.map(({ name, unit, values }, index) => {
      const value = values.find(entry => entry.id === variant.valueIds?.[index])?.value ?? "";
      return { name, value, ...(unit && { unit }) };
    });
  }
  return [
    { name: "Цвет", value: variant.color ?? "" },
    { name: "Размер", value: variant.size ?? "" },
  ].filter(property => property.value);
}

// Quote only text that can be mistaken for another field. The preview, cart
// and seller message must all distinguish the same combinations.
function labelPart(text: string) {
  return /[:"]|,\s|\s[·/]\s|[\r\n]/u.test(text) ? JSON.stringify(text) : text;
}

export function choiceLabel(fields: ProductAttribute[], separator = ", ") {
  return fields.map(field => `${labelPart(field.name)}: ${labelPart(propertyValue(field))}`).join(separator);
}

export function variantLabel(product: Product, variant: ProductVariant, separator = " / ") {
  const fields = variantProperties(product, variant);
  return product.options ? choiceLabel(fields, separator) : fields.map(field => labelPart(propertyValue(field))).join(separator);
}

export function variantPrice(product: Product, variant: ProductVariant) {
  return variant.priceKopecks ?? product.priceKopecks;
}

export function productPriceLabel(product: Product, variants: ProductVariant[] = product.variants) {
  const available = variants.filter(variant => variant.inStock);
  const prices = (available.length ? available : variants).map(variant => variantPrice(product, variant));
  if (!prices.length) return formatCompactRubles(product.priceKopecks);
  const minimum = Math.min(...prices);
  const prefix = prices.some(price => price !== minimum) ? "от " : "";
  return prefix + formatCompactRubles(minimum);
}
