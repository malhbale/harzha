import assert from "node:assert/strict";
import { test } from "node:test";
import { readPropertyList } from "../src/_pages/seller/product-property-list.ts";
import { productData } from "../src/entities/seller/product-input.ts";
import type { ProductAttribute } from "../src/shared/model/product.ts";

function rejected(text: string, line: number | undefined, why: RegExp, existing: ProductAttribute[] = [], options: string[] = []) {
  const snapshot = structuredClone(existing);
  const result = readPropertyList(text, existing, options);
  assert.deepEqual(existing, snapshot);
  assert.ok("error" in result && !("rows" in result));
  assert.equal(result.line, line);
  assert.match(result.error, why);
}

test("plain text, a delimited line and a table can describe a simple product without an option", () => {
  const expected = [
    { name: "Состав", value: "Хлопок: 70%; лён: 30%" },
    { name: "Высота", value: "9,5", unit: "см" },
    { name: "Покрытие", value: 'Глазурь "Утро"' },
    { name: "Объём", value: "0", unit: "мл" },
    { name: "Вес", value: "150 г" },
  ];
  const result = readPropertyList(' Состав: Хлопок:  70%; лён: 30% \nВысота; 9,5; см\r\n\nПокрытие\t"Глазурь ""Утро"""\nОбъём\t0\tмл\rВес: 150 г', [], []);
  assert.deepEqual(result, { rows: expected.map(property => ({ property })) });
  const form = new FormData();
  form.set("productMode", "simple");
  form.set("attributes", JSON.stringify(result.rows.map(row => row.property)));
  const data = productData(form);
  assert.ok(typeof data !== "string");
  assert.deepEqual(data.attributes, expected);
  assert.deepEqual(data.options, []);
  assert.equal(data.variants.length, 1);
});

test("quoted cells may span lines, and the error points to the first physical line of the bad record", () => {
  const prefix = ' \n"Вид\r\nобжига"\t"Два\tраза"\t\r\n\n';
  assert.deepEqual(readPropertyList(prefix, [], []), {
    rows: [{ property: { name: "Вид обжига", value: "Два раза" } }],
  });
  rejected(prefix + 'Высота\t"9"мм\tсм', 5, /кавычки/);
  rejected(prefix + 'Высота\t"9\nмм', 5, /кавычки/);
  rejected(prefix + 'Высота\t""\tсм', 5, /Введите значение/);
  rejected(prefix + '"Вес\nтовара"\t1\tкг\tда', 5, /три столбца/);
  rejected(prefix + 'ВИД ОБЖИГА: Один раз', 5, /уже есть в списке/);
});

test("fill only empty matching fields and blank rows, keeping positions, spelling and declared units", () => {
  const existing = [
    { name: "Покрытие", value: "Матовое" }, { name: "", value: " " },
    { name: "Объём", value: "", unit: "мл" }, { name: "Вес", value: "" },
    { name: "", value: "Ручной ввод" }, { name: "", value: "", unit: "см" },
  ];
  const snapshot = structuredClone(existing);
  assert.deepEqual(readPropertyList("вес\t120\tг\nЦвет: Белый\nОБЪЕ\u0308М: 400 мл\nУход: Ручная мойка", existing, []), {
    rows: [
      { index: 3, property: { name: "Вес", value: "120", unit: "г" } },
      { index: 1, property: { name: "Цвет", value: "Белый" } },
      { index: 2, property: { name: "Объём", value: "400", unit: "мл" } },
      { property: { name: "Уход", value: "Ручная мойка" } },
    ],
  });
  assert.deepEqual(existing, snapshot);
  rejected("Высота: 5\nпокрытие: Новое", 2, /уже заполнено/, existing);
  rejected("Вес: 150", 1, /несколько строк/, [...existing, { name: " ВЕС ", value: "70" }]);
  rejected("Вес: 150\n  вес: 800", 2, /уже есть в списке/, existing);
});

test("unit conflicts are explicit, case-sensitive and never converted or inferred from the name", () => {
  const previous = [{ name: "Мощность", value: "", unit: "мВт" }];
  for (const raw of ["Мощность; 1; МВт", "Мощность: 50 МВт", "Мощность: 400Вт"]) {
    rejected(raw, 1, /мВт/, previous);
  }
  for (const raw of ["Мощность; 10; мВт", "Мощность: 10", "Мощность: 10мВт", "Мощность: 10 мВт"]) {
    assert.deepEqual(readPropertyList(raw, previous, []), {
      rows: [{ index: 0, property: { name: "Мощность", value: "10", unit: "мВт" } }],
    });
  }
  assert.deepEqual(readPropertyList("Размер: 10 МВт\nМетка; 100; 0", [], []), {
    rows: [{ property: { name: "Размер", value: "10 МВт" } }, { property: { name: "Метка", value: "100", unit: "0" } }],
  });
});

test("mismatched suffixes cannot be combined with a column or a reused compound unit", () => {
  const load = [{ name: "Нагрузка", value: "", unit: "Н" }];
  for (const text of ["Масса; 150 кг; г", "Мощность\t400 Вт\tмВт", "Нагрузка: 150 кг/м²",
    "Нагрузка: 150 кг / м", "Нагрузка; 10 кВт·ч; Н", "Нагрузка: 8м^2", "Нагрузка: 150 кг/м² Н",
    "Теплопередача; 0,35 Вт/(м²·К); Вт/(м·К)", "Плотность; 1,2 кг м⁻³; г/л", "Масса; 150 (кг); г"]) {
    rejected("Описание: Матовая\n" + text, 2, /Единица уже указана отдельно/, load);
  }
  const watts = [{ name: "Мощность", value: "", unit: "мВт" }];
  rejected("Мощность\t400 Вт\tмВт", 1, /мВт/, watts);
  const heat = [{ name: "Теплопередача", value: "", unit: "Вт/(м·К)" }];
  rejected("Теплопередача: 0,35 Вт/(м²·К)", 1, /Единица/, heat);
  assert.deepEqual(readPropertyList("Теплопередача: 0,35 Вт/(м·К)", heat, []), {
    rows: [{ index: 0, property: { ...heat[0], value: "0,35" } }],
  });
  for (const value of ["10×20", "10 х 20", "10 на 20", "от 5 до 10", "9,5–11", "1e-3", "1e−3"]) {
    assert.deepEqual(readPropertyList("Длина; " + value + "; см", [], []), {
      rows: [{ property: { name: "Длина", value, unit: "см" } }],
    });
  }
  for (const value of ["от -20 до -10", "от −20 до +10", "от –20 до –10", "от −20 до + 10"]) {
    const expected = { name: "Температура", value, unit: "°C" };
    assert.deepEqual(readPropertyList("Температура; " + value + "; °C", [], []), {
      rows: [{ property: expected }],
    });
    rejected("Температура; " + value + " °F; °C", 1, /Единица/, []);
  }
  assert.deepEqual(readPropertyList("Нагрузка: 150 кг/м²\nСтороны; 10 x 20; см\nРазмеры; 5х20х30; мм",
    [{ name: "Нагрузка", value: "", unit: "кг/м²" }], []), {
    rows: [
      { index: 0, property: { name: "Нагрузка", value: "150", unit: "кг/м²" } },
      { property: { name: "Стороны", value: "10 x 20", unit: "см" } },
      { property: { name: "Размеры", value: "5х20х30", unit: "мм" } },
    ],
  });
});

test("normalized duplicates, buyer choice collisions, malformed rows and overlong fields reject the entire list", () => {
  rejected("\r\n  \t\n", undefined, /хотя бы одну/);
  rejected("Объём: 300\nОБЪЕ\u0308М : 400", 2, /уже есть/);
  rejected("Вес: 200\nМесто  сбора: Горы", 2, /параметрах выбора/, [], [" МЕСТО СБОРА "]);
  rejected("Вес: 200\nцвет: Синий", 2, /параметрах выбора/, [], ["Цвет", "Размер"]);
  rejected("Вес: 200\nПокрытие", 2, /Название/);
  rejected("Вес: 200\n; 200; г", 2, /название/);
  rejected("Вес: 200\nУход:  ", 2, /значение/);
  rejected("Вес: 200\nУход: бережный\u0000", 2, /символы/);
  rejected("Вес: 200\nУход: \ud800", 2, /символы/);
  rejected("Вес: 200\n" + "Я".repeat(41) + ": 1", 2, /40 символов/);
  rejected("Вес: 200\nУход: " + "Я".repeat(121), 2, /120 символов/);
  rejected("Вес: 200\nДлина; 1;" + "Я".repeat(13), 2, /12 символов/);
});

test("attached and spaced unit symbols produce exactly one declared suffix", () => {
  for (const unit of ["₽", "$", "€", "‰", "′", "″", "°C", "%", "см", "мВт", "кг/м²", "Вт/(м·К)"]) {
    const property = { name: "Показатель", value: "100", unit };
    for (const separator of ["", " ", "\u202f"]) {
      const raw = "100" + separator + unit;
      assert.deepEqual(readPropertyList("Показатель; " + raw + "; " + unit, [], []), {
        rows: [{ property }],
      });
      assert.deepEqual(readPropertyList("Показатель: " + raw, [{ ...property, value: "" }], []), {
        rows: [{ index: 0, property }],
      });
      rejected("Показатель; " + raw + "; ед.", 1, /Единица/);
    }
  }
});

test("clipboard fractions and Unicode numbers keep their spelling and cannot silently acquire a second unit", () => {
  const name = "Объём";
  const previous = [{ name, value: "", unit: "мл" }];
  for (const value of ["½", "1½", "¼", "⅓", "1 ¾", "1/2", "１２", "٣", "۰٫۵"]) {
    for (const gap of ["", " ", "\u202f"]) {
      const expected = { name, value, unit: "мл" };
      assert.deepEqual(readPropertyList(name + ": " + value + gap + "мл", previous, []), {
        rows: [{ property: expected, index: 0 }],
      });
      assert.deepEqual(readPropertyList(name + "; " + value + gap + "мл; мл", [], []), {
        rows: [{ property: expected }],
      });
      rejected(name + ": " + value + gap + "л", 1, /Единица/, previous);
      rejected(name + "; " + value + gap + "л; мл", 1, /Единица/);
    }
    assert.deepEqual(readPropertyList(name + ": " + value + " л", [], []), {
      rows: [{ property: { name, value: value + " л" } }],
    });
  }
  const table = readPropertyList("Объём\t¾ мл\tмл\nШирина\t1½\tсм", [], []);
  assert.ok("rows" in table);
  const form = new FormData();
  form.set("productMode", "simple");
  form.set("attributes", JSON.stringify(table.rows.map(row => row.property)));
  const saved = productData(form);
  assert.ok(typeof saved !== "string");
  assert.deepEqual(saved.attributes, [{ name, value: "¾", unit: "мл" }, { name: "Ширина", value: "1½", unit: "см" }]);
  rejected("Ширина\t1½\tсм\nОбъём\t½ л\tмл", 2, /Единица/);
  rejected("Температура; 3℉; ℃", 1, /Единица/);
  rejected("Температура; 3℃; ℉", 1, /Единица/);
  assert.deepEqual(readPropertyList("Температура; +3℃; ℃", [], []), {
    rows: [{ property: { name: "Температура", value: "+3", unit: "℃" } }],
  });
});

test("a full card still accepts values for all of its fifteen blank fields", () => {
  const placeholders = Array.from({ length: 15 }, (_, i) => ({ name: "Признак " + i, value: "" }));
  const lines = placeholders.map(field => field.name + ": Да").reverse().join("\n");
  assert.ok("rows" in readPropertyList(lines, [], []));
  assert.deepEqual(readPropertyList(lines, placeholders, []), {
    rows: placeholders.map(({ name }, index) => ({ index, property: { name, value: "Да" } })).reverse(),
  });
  rejected(lines + "\nЕщё: Нет", 16, /до 15/, placeholders);
  rejected(lines + "\nЕщё: Нет", 16, /до 15/);
  rejected("Ещё: Нет", 1, /до 15/, placeholders);
});
