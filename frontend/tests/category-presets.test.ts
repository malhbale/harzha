import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryPresets } from "../src/_pages/seller/category-presets.ts";
import { quickOptions, templates } from "../src/_pages/seller/product-options-model.ts";

const category = "Чайные наборы";
const item = (fields: readonly { name: string; unit?: string }[]) => ({
  category,
  archived: false,
  options: fields.map(({ name, unit }, index) => ({
    id: `parameter-${index}`, name, unit, values: [{ id: `value-${index}`, value: "Сохранённое значение" }],
  })),
});

test("category presets use only active structured listings from the exact selected category", () => {
  const active = item([{ name: "Аромат" }]);
  const uncategorized = { ...active, category: "" };
  const items = [
    active,
    { ...item([{ name: "Архивный параметр" }]), archived: true },
    { ...item([{ name: "Другой параметр" }]), category: category.toLowerCase() },
    { ...item([{ name: "Параметр соседней категории" }]), category: `${category} ` },
    { ...active, options: undefined, variants: [{ id: "legacy", color: "Синий", size: "L", inStock: true }] },
    item([]),
    uncategorized,
    { ...active, category: " " },
  ];
  assert.deepEqual(categoryPresets(items, category, []), [[{ name: "Аромат", unit: "" }]]);
  assert.deepEqual(categoryPresets(items, "", []), []);
  assert.deepEqual(categoryPresets(items, " ", []), []);
});

test("category presets rank by frequency, break ties by first appearance and keep at most three", () => {
  const preset = (name: string) => item([{ name }]);
  const items = [
    preset("Аромат"), preset("Подарочная   упаковка"), preset("Купаж"), preset("Сезон"),
    preset("  ПОДАРОЧНАЯ УПАКОВКА "), preset("аромат"), preset("КУПАЖ"), preset("купаж"),
  ];
  assert.deepEqual(categoryPresets(items, category, []), [
    [{ name: "Купаж", unit: "" }],
    [{ name: "Аромат", unit: "" }],
    [{ name: "Подарочная упаковка", unit: "" }],
  ]);
});

test("category presets preserve parameter order and significant unit case", () => {
  const power = { name: "Мощность", unit: "мВт" };
  const wavelength = { name: "Длина волны", unit: "нм" };
  const highPower = { ...power, unit: "МВт" };
  const items = [
    item([power, wavelength]),
    item([{ name: "МОЩНОСТЬ", unit: "  мВт  " }, { ...wavelength, unit: " нм " }]),
    item([wavelength, power]),
    item([highPower, wavelength]),
  ];
  assert.deepEqual(categoryPresets(items, category, []), [[power, wavelength], [wavelength, power], [highPower, wavelength]]);
});

test("category presets reject full sets with conflicting, blank, duplicate or oversized fields", () => {
  const aroma = { name: "Аромат" };
  const items = [
    item([aroma, { name: "  Страна  производства  " }]),
    item([aroma, { name: " " }]),
    item([aroma, { name: " аромат " }]),
    item([aroma, { name: "я".repeat(41) }]),
    item([aroma, { name: "Мощность", unit: "я".repeat(13) }]),
    item([aroma, { name: "Помол" }, { name: "Сбор" }, { name: "Купаж" }, { name: "Сезон" }]),
    item([{ name: "Купаж" }]),
  ];
  assert.deepEqual(categoryPresets(items, category, [{ name: "СТРАНА производства" }]), [[{ name: "Купаж", unit: "" }]]);
});

test("category presets suppress complete built-in matches and return a fresh copy of the names and units", () => {
  const custom = item([{ name: "вес", unit: "кг" }]);
  const orderedDifferently = [templates.Кофе[1], templates.Кофе[0]];
  const items = [
    ...Object.values(quickOptions).map(option => item([{ ...option, name: option.name.toUpperCase() }])),
    ...Object.values(templates).map(item),
    item(orderedDifferently),
    custom,
  ];
  const expected = [orderedDifferently, [{ name: "вес", unit: "кг" }]];
  const presets = categoryPresets(items, category, []);
  assert.deepEqual(presets, expected);
  presets[1][0].name = "Изменённый параметр";
  assert.equal(custom.options[0].name, "вес");
  assert.deepEqual(categoryPresets(items, category, []), expected);
});
