import assert from "node:assert/strict";
import { test } from "node:test";
import { propertyErrors, propertySuggestions } from "../src/_pages/seller/product-properties-model.ts";
import { productData } from "../src/entities/seller/product-input.ts";

test("suggestions prioritize the selected category and reuse definitions without values", () => {
  const items = [
    { category: "Чай", attributes: [{ name: " Масса ", value: "150", unit: "г" }, { name: "Место   сбора", value: "Алтай" }] },
    { category: "Кофе", attributes: [{ name: "Масса", value: "1", unit: "кг" }, { name: "Степень обжарки", value: "Средняя" }] },
    { category: "Чай", attributes: [{ name: "масса", value: "250", unit: " г " }] },
  ];
  assert.deepEqual(propertySuggestions(items, "Чай", [], []), {
    category: [{ name: "Масса", unit: "г" }, { name: "Место сбора" }],
    shop: [{ name: "Степень обжарки" }],
  });
  const fromShop = propertySuggestions(items, "", [{ name: " место сбора " }], [" СТЕПЕНЬ   ОБЖАРКИ "]);
  assert.deepEqual(fromShop, { category: [], shop: [{ name: "Масса" }] });
});

test("category suggestions omit active parameter names and ambiguous units", () => {
  const items = [
    { category: "Посуда", attributes: [{ name: "Объём", value: "0,5", unit: "л" }, { name: "Цвет", value: "Белый" }] },
    { category: "Посуда", attributes: [{ name: "Объём", value: "500 мл" }] },
    { category: "Вазы", attributes: [{ name: "Высота", value: "15", unit: "см" }] },
  ];
  assert.deepEqual(propertySuggestions(items, "Посуда", [], [" цвет "]), {
    category: [{ name: "Объём" }], shop: [{ name: "Высота", unit: "см" }],
  });
});

test("editor rejects property name conflicts with the same normalization as save", () => {
  const attributes = [
    { name: "Место   сбо́ра", value: "Кавказ" },
    { name: " место сбо́ра ", value: "Алтай" },
    { name: " РАЗМЕР ", value: "3" },
  ];
  const errors = propertyErrors(attributes, ["Цвет", "Размер"]);
  assert.equal(errors[0].name, undefined);
  assert.match(errors[1].name!, /с таким названием уже есть/);
  assert.match(errors[2].name!, /уже есть в параметрах выбора/);
  assert.match(propertyErrors([{ name: "Объём", value: "500" }], ["ОБЪЕ\u0308М"])[0].name!, /в параметрах выбора/);
  const form = new FormData();
  form.set("productMode", "clothing");
  for (const invalid of [attributes.slice(0, 2), attributes.slice(2)]) {
    form.set("attributes", JSON.stringify(invalid));
    assert.match(String(productData(form)), /не должны повторяться/);
  }
});

test("a started row requires both fields and cannot exceed server limits", () => {
  assert.deepEqual(propertyErrors([], []), []);
  assert.deepEqual(propertyErrors([{ name: "  ", value: "\t" }], [])[0], {
    name: "Введите название.", value: "Введите значение.", unit: undefined,
  });
  const [long] = propertyErrors([{ name: "Н".repeat(41), value: "З".repeat(121), unit: "Е".repeat(13) }], []);
  assert.match(long.name!, /40 символов/);
  assert.match(long.value!, /120 символов/);
  assert.match(long.unit!, /12 символов/);
  const tooMany = Array.from({ length: 16 }, (_, index) => ({ name: `Название ${index}`, value: "1" }));
  assert.equal(propertyErrors(tooMany, [])[14].name, undefined);
  assert.match(propertyErrors(tooMany, [])[15].name!, /до 15 характеристик/);
});
