import assert from "node:assert/strict";
import { test } from "node:test";
import { appendVariantList, batchCapacity, readVariantList } from "../src/_pages/seller/product-options-batch.ts";
import { MAX_COMBINATIONS, newCombination, optionsDraft, quickOptions, templates } from "../src/_pages/seller/product-options-model.ts";

test("quick starts offer one editable parameter and retain the category templates", () => {
  assert.deepEqual(Object.values(quickOptions), [
    { name: "Вес", unit: "г" }, { name: "Объём", unit: "мл" }, { name: "Цвет", unit: "" },
    { name: "Формат", unit: "" }, { name: "", unit: "" },
  ]);
  assert.deepEqual(Object.keys(templates), ["Кофе", "Ноутбук", "Одежда"]);
});

test("a single parameter accepts one value per line without splitting decimal or punctuated labels", () => {
  const draft = optionsDraft(null, false);
  assert.deepEqual(readVariantList("  1,5  мл  \r\n\r\nГранат; мята\n", draft), {
    values: [["1,5 мл"], ["Гранат; мята"]],
  });
  assert.deepEqual(readVariantList("\r\n   \t", draft), { error: "Введите хотя бы один вариант." });
});

test("a single parameter rejects pasted rows with more than one table column", () => {
  const draft = optionsDraft(null, true);
  assert.deepEqual(readVariantList("250\r\n500\r\n", draft), { values: [["250"], ["500"]] });
  for (const columns of ["500\tЗерно", "\t500", "500\t"]) {
    assert.deepEqual(readVariantList(`250\r\n${columns}\r\n`, draft), {
      error: "Строка 2. Вставьте только один столбец таблицы.",
    });
  }
});

test("batch input accepts explicit combinations and pasted table cells", () => {
  const options = templates.Кофе.map((option, index) => ({ ...option, key: String(index) }));
  const draft = { options, variants: [newCombination("initial", 2)] };
  assert.deepEqual(readVariantList("250; Зерно\n500\tПомол фильтр\n250\tТурка; мелко", draft), {
    values: [["250", "Зерно"], ["500", "Помол фильтр"], ["250", "Турка; мелко"]],
  });
  assert.match((readVariantList("250; Зерно\n\n500;", draft) as { error: string }).error, /Строка 3.*Заполните/);
  assert.match((readVariantList("250; Зерно; Турка", draft) as { error: string }).error, /Строка 1.*2 значения/);
  assert.match((readVariantList(`250; ${"Я".repeat(65)}`, draft) as { error: string }).error, /64 символов/);
});

test("batch duplicate detection shares value equivalence with the product", () => {
  const draft = optionsDraft(null, true);
  draft.variants[0].values = ["2XL"];
  assert.match((readVariantList("3XL\n2xl", draft) as { error: string }).error, /Строка 2.*уже есть/);
  assert.match((readVariantList("Кремовый  белый\nкремовый белый", draft) as { error: string }).error, /Строка 2.*уже есть/);
  assert.match((readVariantList("10мВт\n10 мВт", draft) as { error: string }).error, /Строка 2.*уже есть/);
  assert.deepEqual(readVariantList("10 мВт\n10 МВт", draft), { values: [["10 мВт"], ["10 МВт"]] });
});

test("the first listed value fills a blank initial row while preserving its existing settings", () => {
  const draft = optionsDraft(null, false);
  const initial = { ...draft.variants[0], price: "350,50", swatch: "#AA2233" };
  draft.variants = [initial];
  const next = appendVariantList(draft, [["Красный"], ["Белый"]], () => "new");
  assert.deepEqual(next.variants, [
    { ...initial, values: ["Красный"] },
    { ...newCombination("new", 1), values: ["Белый"] },
  ]);
  assert.deepEqual(initial.values, [""]);
  const appended = appendVariantList({ ...draft, variants: next.variants }, [["Чёрный"]], () => "third");
  assert.deepEqual(appended.variants.slice(0, 2), next.variants);
  assert.equal(appended.variants[2].key, "third");
});

test("the batch limit counts current rows and allows exactly one hundred total", () => {
  const draft = optionsDraft(null, true);
  const lines = Array.from({ length: MAX_COMBINATIONS }, (_, index) => String(index + 1));
  assert.equal(batchCapacity(draft), MAX_COMBINATIONS);
  assert.deepEqual(readVariantList(lines.join("\n"), draft), { values: lines.map(line => [line]) });
  draft.variants[0].values = ["Прежний"];
  assert.equal(batchCapacity(draft), MAX_COMBINATIONS - 1);
  assert.deepEqual(readVariantList(lines.slice(0, -1).join("\n"), draft), {
    values: lines.slice(0, -1).map(line => [line]),
  });
  assert.match((readVariantList(lines.join("\n"), draft) as { error: string }).error, /Строка 100.*до 100/);
});
