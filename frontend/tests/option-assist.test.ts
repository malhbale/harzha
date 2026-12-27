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
    rows: [{ values: ["1,5 мл"] }, { values: ["Гранат; мята"] }],
  });
  assert.deepEqual(readVariantList("Гранат; мята", draft, { price: false, stock: false }), {
    rows: [{ values: ["Гранат; мята"] }],
  });
  assert.deepEqual(readVariantList("\r\n   \t", draft), { error: "Введите хотя бы один вариант." });
});

test("a single parameter rejects pasted rows with more than one table column", () => {
  const draft = optionsDraft(null, true);
  assert.deepEqual(readVariantList("250\r\n500\r\n", draft), { rows: [{ values: ["250"] }, { values: ["500"] }] });
  for (const columns of ["500\tЗерно", "\t500", "500\t"]) {
    assert.deepEqual(readVariantList(`250\r\n${columns}\r\n`, draft), {
      error: "Строка 2. Вставьте только один столбец таблицы.",
      line: 2,
    });
  }
});

test("batch input accepts explicit combinations and pasted table cells", () => {
  const options = templates.Кофе.map((option, index) => ({ ...option, key: String(index) }));
  const draft = { options, variants: [newCombination("initial", 2)] };
  assert.deepEqual(readVariantList("250; Зерно\n500\tПомол фильтр\n250\tТурка; мелко", draft), {
    rows: [{ values: ["250", "Зерно"] }, { values: ["500", "Помол фильтр"] }, { values: ["250", "Турка; мелко"] }],
  });
  assert.match((readVariantList("250; Зерно\n\n500;", draft) as { error: string }).error, /Строка 3.*Заполните/);
  assert.match((readVariantList("250; Зерно; Турка", draft) as { error: string }).error, /Строка 1.*2 значения/);
  assert.match((readVariantList(`250; ${"Я".repeat(65)}`, draft) as { error: string }).error, /64 символов/);
});

test("TSV decodes quoted cells with doubled quotes, tabs, and line breaks", () => {
  const draft = optionsDraft(null, true);
  const columns = { price: true, stock: true };
  const pasted = [
    '"Шлифовка ""Матовая"""\t850\tда',
    '"Две\r\nстроки\tтабуляция"\t"720"\t"нет"',
    'Пустая цена\t""\tда',
    'Экран 13"\t1200\t"да"',
  ].join("\r\n");
  assert.deepEqual(readVariantList(pasted, draft, columns), {
    rows: [
      { values: ['Шлифовка "Матовая"'], price: "850", inStock: true },
      { values: ["Две строки табуляция"], price: "720", inStock: false },
      { values: ["Пустая цена"], price: "", inStock: true },
      { values: ['Экран 13"'], price: "1200", inStock: true },
    ],
  });
  assert.deepEqual(readVariantList('"Первая\tстрока"', draft), { rows: [{ values: ["Первая строка"] }] });
});

test("literal quotes remain in manual rows and semicolon rows mixed with TSV", () => {
  const draft = optionsDraft(null, true);
  assert.deepEqual(readVariantList('"Гранат; мята"\nЭкран 13"\n"Кавычка', draft), {
    rows: [{ values: ['"Гранат; мята"'] }, { values: ['Экран 13"'] }, { values: ['"Кавычка'] }],
  });
  const columns = { price: true, stock: true };
  assert.deepEqual(readVariantList('"Гранат";50;да\n"Ручная;150;нет\n"Две\nстроки"\t720\tда\nЭкран 13";800;да', draft, columns), {
    rows: [
      { values: ['"Гранат"'], price: "50", inStock: true },
      { values: ['"Ручная'], price: "150", inStock: false },
      { values: ["Две строки"], price: "720", inStock: true },
      { values: ['Экран 13"'], price: "800", inStock: true },
    ],
  });
});

test("malformed TSV rejects the entire list and uses physical record start lines", () => {
  const draft = optionsDraft(null, true);
  const columns = { price: true, stock: true };
  const prefix = '"Две\r\nстроки"\t720\tда\r\n\r\n';
  for (const invalid of ['Цвет\t850\t"нет\r\nв наличии', '"Значение"х\t850\tда', '"Значение""\t850\tда']) {
    assert.deepEqual(readVariantList(prefix + invalid, draft, columns), {
      error: "Строка 4. Проверьте кавычки в ячейках.", line: 4,
    });
  }
  assert.deepEqual(readVariantList(prefix + '"Долго\nдержится"\tне цена\tда', draft, columns), {
    error: "Строка 4. Введите цену, например 850,50.", line: 4,
  });
  assert.deepEqual(readVariantList(prefix + '"Долго\nдержится"\t850\tда\nДругой\t850\t?', draft, columns), {
    error: "Строка 6. Для наличия введите «да» или «нет».", line: 6,
  });
  assert.deepEqual(draft, optionsDraft(null, true));
});

test("batch duplicate detection shares value equivalence with the product", () => {
  const draft = optionsDraft(null, true);
  draft.variants[0].values = ["2XL"];
  assert.match((readVariantList("3XL\n2xl", draft) as { error: string }).error, /Строка 2.*уже есть/);
  assert.match((readVariantList("Кремовый  белый\nкремовый белый", draft) as { error: string }).error, /Строка 2.*уже есть/);
  assert.match((readVariantList("10мВт\n10 мВт", draft) as { error: string }).error, /Строка 2.*уже есть/);
  assert.deepEqual(readVariantList("10 мВт\n10 МВт", draft), { rows: [{ values: ["10 мВт"] }, { values: ["10 МВт"] }] });
});

test("the first listed value fills a blank initial row while preserving its existing settings", () => {
  const draft = optionsDraft(null, false);
  const initial = { ...draft.variants[0], price: "350,50", swatch: "#AA2233" };
  draft.variants = [initial];
  const next = appendVariantList(draft, [{ values: ["Красный"] }, { values: ["Белый"] }], () => "new");
  assert.deepEqual(next.variants, [
    { ...initial, values: ["Красный"] },
    { ...newCombination("new", 1), values: ["Белый"] },
  ]);
  assert.deepEqual(initial.values, [""]);
  const appended = appendVariantList({ ...draft, variants: next.variants }, [{ values: ["Чёрный"] }], () => "third");
  assert.deepEqual(appended.variants.slice(0, 2), next.variants);
  assert.equal(appended.variants[2].key, "third");
});

test("the batch limit counts current rows and allows exactly one hundred total", () => {
  const draft = optionsDraft(null, true);
  const lines = Array.from({ length: MAX_COMBINATIONS }, (_, index) => String(index + 1));
  assert.equal(batchCapacity(draft), MAX_COMBINATIONS);
  assert.deepEqual(readVariantList(lines.join("\n"), draft), { rows: lines.map(line => ({ values: [line] })) });
  draft.variants[0].values = ["Прежний"];
  assert.equal(batchCapacity(draft), MAX_COMBINATIONS - 1);
  assert.deepEqual(readVariantList(lines.slice(0, -1).join("\n"), draft), {
    rows: lines.slice(0, -1).map(line => ({ values: [line] })),
  });
  assert.match((readVariantList(lines.join("\n"), draft) as { error: string }).error, /Строка 100.*до 100/);
});

test("the price column accepts decimal separators and spaces between thousands", () => {
  const draft = optionsDraft(null, true);
  assert.deepEqual(readVariantList([
    "Гранат; мята\t 1 280,50 ", "Имбирь;1\u202f130", "Лайм;1\u00a0234.5", "Яблоко;0,01",
    "Вишня;99 999 999.99", "Киви\t", "Малина;  ",
  ].join("\n"), draft, { price: true, stock: false }), {
    rows: [
      { values: ["Гранат; мята"], price: "1280,50" }, { values: ["Имбирь"], price: "1130" },
      { values: ["Лайм"], price: "1234.5" }, { values: ["Яблоко"], price: "0,01" },
      { values: ["Вишня"], price: "99999999.99" }, { values: ["Киви"], price: "" }, { values: ["Малина"], price: "" },
    ],
  });
});

test("a malformed price rejects the whole list and reports its physical line", () => {
  const draft = optionsDraft(null, true);
  for (const price of [
    "1 28", "1  280", "1 280 ,50", "1280,501", "1,280.50", "1280 ₽", "+50", "-50", "1_280", "1e3",
    "0", "0,00", "100 000 000", "850,", "Цена",
  ]) {
    assert.deepEqual(readVariantList(`250;850\r\n\r\n500;${price}\r\n`, draft, { price: true, stock: false }), {
      error: "Строка 3. Введите цену, например 850,50.", line: 3,
    }, price);
  }
  assert.deepEqual(draft, optionsDraft(null, true));
});

test("the stock column reads only explicit availability values", () => {
  const draft = optionsDraft(null, true);
  assert.deepEqual(readVariantList("1;Да\n2\t1\n3; В  НАЛИЧИИ \n4;нЕт\n5\t0\n6;Нет в наличии", draft, { price: false, stock: true }), {
    rows: [
      { values: ["1"], inStock: true }, { values: ["2"], inStock: true }, { values: ["3"], inStock: true },
      { values: ["4"], inStock: false }, { values: ["5"], inStock: false }, { values: ["6"], inStock: false },
    ],
  });
  for (const stock of ["", " ", "2", "01", "true", "нет!", "под заказ"]) {
    assert.deepEqual(readVariantList(`1\tда\r\n\r\n2\t${stock}`, draft, { price: false, stock: true }), {
      error: "Строка 3. Для наличия введите «да» или «нет».", line: 3,
    }, stock);
  }
});

test("with both columns enabled a row ends in price and then stock", () => {
  const options = templates.Кофе.map((option, index) => ({ ...option, key: String(index) }));
  const draft = { options, variants: [newCombination("initial", 2)] };
  const columns = { price: true, stock: true };
  assert.deepEqual(readVariantList("250\tЗерно\t1 280,50\tда\r\n\r\n500;Фильтр;;нет", draft, columns), {
    rows: [{ values: ["250", "Зерно"], price: "1280,50", inStock: true }, { values: ["500", "Фильтр"], price: "", inStock: false }],
  });
  for (const cells of ["500;Фильтр;да", "500;Фильтр;1500;да;", "500\tФильтр\t1500\tда\tнет"]) {
    assert.deepEqual(readVariantList(`250;Зерно;850;да\n\n${cells}`, draft, columns), {
      error: "Строка 3. Столбцов должно быть 4.", line: 3,
    });
  }
  assert.deepEqual(readVariantList("500;Фильтр;да;1500", draft, columns), {
    error: "Строка 1. Введите цену, например 850,50.", line: 1,
  });
  assert.deepEqual(readVariantList("500;Фильтр;1500;", draft, columns), {
    error: "Строка 1. Для наличия введите «да» или «нет».", line: 1,
  });
  assert.deepEqual(readVariantList("500;;1500;нет", draft, columns), {
    error: "Строка 1. Заполните все значения.", line: 1,
  });
});

test("columns for price and stock leave option length, duplicate and batch limits intact", () => {
  const draft = optionsDraft(null, true);
  draft.variants[0].values = ["10 мВт"];
  const columns = { price: true, stock: true };
  assert.deepEqual(readVariantList("10мВт\t500\tнет", draft, columns), {
    error: "Строка 1. Такой вариант уже есть.", line: 1,
  });
  assert.deepEqual(readVariantList("Кремовый  белый;500;да\nкремовый белый;750;нет", draft, columns), {
    error: "Строка 2. Такой вариант уже есть.", line: 2,
  });
  const value = "Я".repeat(64);
  assert.deepEqual(readVariantList(`${value};500;да`, draft, columns), { rows: [{ values: [value], price: "500", inStock: true }] });
  assert.deepEqual(readVariantList(`${value}Я;500;да`, draft, columns), {
    error: "Строка 1. В каждом значении должно быть до 64 символов.", line: 1,
  });
  const lines = Array.from({ length: MAX_COMBINATIONS }, (_, index) => `${index + 1};850;нет`);
  const result = readVariantList(lines.slice(0, -1).join("\n"), draft, columns);
  assert.ok("rows" in result);
  assert.equal(appendVariantList(draft, result.rows, () => "new").variants.length, MAX_COMBINATIONS);
  assert.deepEqual(readVariantList(`\n${lines.join("\n")}`, draft, columns), {
    error: "Строка 101. Всего можно добавить до 100 вариантов.", line: 101,
  });
});

test("applying the selected columns preserves the other fields of the initial row", () => {
  const draft = optionsDraft(null, false);
  const initial = { ...draft.variants[0], price: "350,50", swatch: "#AA2233" };
  draft.variants = [initial];
  const states = [
    { columns: { price: false, stock: false }, text: "Красный", price: "350,50", inStock: false },
    { columns: { price: true, stock: false }, text: "Красный;", price: "", inStock: false },
    { columns: { price: false, stock: true }, text: "Красный;да", price: "350,50", inStock: true },
    { columns: { price: true, stock: true }, text: "Красный;850;да", price: "850", inStock: true },
  ];
  for (const { columns, text, price, inStock } of states) {
    const result = readVariantList(text, draft, columns);
    assert.ok("rows" in result);
    const next = appendVariantList(draft, result.rows, () => "new");
    const expected = [{ ...initial, values: ["Красный"], price, inStock }];
    assert.deepEqual(next.added, expected);
    assert.deepEqual(next.variants, expected);
  }
  const next = appendVariantList(draft, [{ values: ["Красный"] }, { values: ["Белый"], price: "750", inStock: false }], () => "new");
  assert.deepEqual(next.added[1], { ...newCombination("new", 1), values: ["Белый"], price: "750", inStock: false });
  assert.deepEqual(appendVariantList(draft, [], () => "unused"), { added: [], variants: [initial] });
  assert.deepEqual(draft.variants, [{ ...optionsDraft(null, false).variants[0], price: "350,50", swatch: "#AA2233" }]);
});
