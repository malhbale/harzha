import type { Listing } from "@/entities/seller";
import { normalizeText, propertyKey } from "../../shared/model/product.ts";
import { MAX_OPTIONS, quickOptions, templates } from "./product-options-model.ts";

type Preset = { name: string; unit: string }[];

const presetKey = (preset: Preset) => JSON.stringify(preset.map(({ name, unit }) => [propertyKey(name), unit]));

const builtInKeys = new Set([
  ...Object.values(quickOptions).map(option => presetKey([option])),
  ...Object.values(templates).map(presetKey),
]);

function readPreset(options: Listing["options"], attributeNames: ReadonlySet<string>): Preset | undefined {
  if (!Array.isArray(options) || !options.length || options.length > MAX_OPTIONS) return;
  const preset: Preset = [];
  const names = new Set(attributeNames);
  for (const option of options) {
    if (typeof option?.name !== "string" || (option.unit !== undefined && typeof option.unit !== "string")) return;
    const name = normalizeText(option.name);
    const unit = normalizeText(option.unit ?? "");
    const key = propertyKey(name);
    if (!name || name.length > 40 || unit.length > 12 || names.has(key)) return;
    names.add(key);
    preset.push({ name, unit });
  }
  return preset;
}

export function categoryPresets(
  items: readonly Pick<Listing, "category" | "options" | "archived">[],
  category: string,
  attributes: readonly { name: string }[],
): Preset[] {
  if (!category.trim()) return [];
  const attributeNames = new Set(attributes.map(({ name }) => propertyKey(name)));
  const ranked = new Map<string, { preset: Preset; count: number }>();
  for (const item of items) {
    if (item.archived || item.category !== category) continue;
    const preset = readPreset(item.options, attributeNames);
    if (!preset) continue;
    const key = presetKey(preset);
    if (builtInKeys.has(key)) continue;
    const entry = ranked.get(key);
    if (entry) entry.count++;
    else ranked.set(key, { preset, count: 1 });
  }
  // Stable sorting preserves the order of first appearance when counts tie.
  return [...ranked.values()].sort((a, b) => b.count - a.count).slice(0, 3).map(({ preset }) => preset);
}
