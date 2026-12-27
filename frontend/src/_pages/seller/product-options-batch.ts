import { parsePrice } from "../../shared/lib/money.ts";
import { normalizeText, propertyKey } from "../../shared/model/product.ts";
import {
  combinationKey, MAX_COMBINATIONS, MAX_OPTION_VALUE, newCombination, type OptionsDraft,
} from "./product-options-model.ts";

export type VariantListRow = { values: string[]; price?: string; inStock?: boolean };
export type VariantListColumns = { price: boolean; stock: boolean };

const stockValues = new Map([
  ["да", true], ["1", true], ["в наличии", true],
  ["нет", false], ["0", false], ["нет в наличии", false],
]);

function normalizeListedPrice(raw: string) {
  return raw.trim().replace(/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?=[.,]|$)/u,
    rubles => rubles.replace(/[ \u00a0\u202f]/gu, ""));
}

function lineError(line: number, message: string) {
  return { error: `Строка ${line}. ${message}`, line };
}

function readTableRow(text: string, start: number, hasTab: boolean): { cells: string[]; end: number } | { error: string } | undefined {
  const cells: string[] = [];
  const quotedCell = /"((?:[^"]|"")*)"/uy;
  const plainCell = /[^\t\n]*/uy;
  let end = start;
  for (;;) {
    if (text[end] === '"') {
      quotedCell.lastIndex = end;
      const match = quotedCell.exec(text);
      const next = text[quotedCell.lastIndex];
      if (!match || (next !== undefined && next !== "\t" && next !== "\n")) {
        return hasTab ? { error: "Проверьте кавычки в ячейках." } : undefined;
      }
      hasTab ||= match[1].includes("\t");
      cells.push(match[1].replaceAll('""', '"'));
      end = quotedCell.lastIndex;
    } else {
      plainCell.lastIndex = end;
      cells.push(plainCell.exec(text)![0]);
      end = plainCell.lastIndex;
    }
    if (text[end] !== "\t") return hasTab ? { cells, end } : undefined;
    hasTab = true;
    end++;
  }
}

function emptyVariant({ variants }: OptionsDraft) {
  return variants.length === 1 && variants[0].values.every(value => !normalizeText(value)) ? variants[0] : undefined;
}

export function batchCapacity(draft: OptionsDraft) {
  return MAX_COMBINATIONS - draft.variants.length + Number(!!emptyVariant(draft));
}

export function readVariantList(
  text: string,
  draft: OptionsDraft,
  { price: includePrice, stock: includeStock }: VariantListColumns = { price: false, stock: false },
): { rows: VariantListRow[] } | { error: string; line?: number } {
  const count = draft.options.length;
  const expectedColumns = count + Number(includePrice) + Number(includeStock);
  const capacity = batchCapacity(draft);
  const existing = new Set(draft.variants.map(row => combinationKey(row.values, count)));
  const rows: VariantListRow[] = [];
  const input = text.replace(/\r\n?/gu, "\n");
  const hasTableRows = input.includes("\t");
  let offset = 0;
  let physicalLine = 1;
  while (offset < input.length) {
    const lineNumber = physicalLine;
    const newline = input.indexOf("\n", offset);
    const lineEnd = newline < 0 ? input.length : newline;
    const line = input.slice(offset, lineEnd);
    const hasTab = line.includes("\t");
    const tableRow = line.trim() && (hasTab || (hasTableRows && line.startsWith('"')))
      ? readTableRow(input, offset, hasTab)
      : undefined;
    if (tableRow && "error" in tableRow) return lineError(lineNumber, tableRow.error);
    const rowEnd = tableRow?.end ?? lineEnd;
    physicalLine += rowEnd === lineEnd ? 1 : input.slice(offset, rowEnd).split("\n").length;
    offset = rowEnd + 1;
    if (!line.trim()) continue;
    const cells = tableRow?.cells ?? (expectedColumns === 1 ? [line] : line.split(";"));
    if (cells.length !== expectedColumns) {
      if (expectedColumns > count) return lineError(lineNumber, `Столбцов должно быть ${expectedColumns}.`);
      return lineError(lineNumber, count === 1 ? "Вставьте только один столбец таблицы." : `Укажите ${count} значения через «;».`);
    }
    const values = cells.slice(0, count).map(normalizeText);
    const key = combinationKey(values, count);
    if (!key) return lineError(lineNumber, "Заполните все значения.");
    if (values.some(value => value.length > MAX_OPTION_VALUE)) {
      return lineError(lineNumber, `В каждом значении должно быть до ${MAX_OPTION_VALUE} символов.`);
    }
    if (existing.has(key)) return lineError(lineNumber, "Такой вариант уже есть.");
    if (rows.length >= capacity) return lineError(lineNumber, `Всего можно добавить до ${MAX_COMBINATIONS} вариантов.`);

    const row: VariantListRow = { values };
    if (includePrice) {
      const price = normalizeListedPrice(cells[count]);
      if (price && parsePrice(price) === undefined) return lineError(lineNumber, "Введите цену, например 850,50.");
      row.price = price;
    }
    if (includeStock) {
      const inStock = stockValues.get(propertyKey(cells[expectedColumns - 1]));
      if (inStock === undefined) return lineError(lineNumber, "Для наличия введите «да» или «нет».");
      row.inStock = inStock;
    }
    existing.add(key);
    rows.push(row);
  }
  return rows.length ? { rows } : { error: "Введите хотя бы один вариант." };
}

export function appendVariantList(draft: OptionsDraft, rows: VariantListRow[], newKey: () => string) {
  const placeholder = emptyVariant(draft);
  const added = rows.map((row, index) => {
    const variant = index === 0 && placeholder ? placeholder : newCombination(newKey(), draft.options.length);
    return { ...variant, values: row.values, price: row.price ?? variant.price, inStock: row.inStock ?? variant.inStock };
  });
  return { added, variants: [...(placeholder && added.length ? [] : draft.variants), ...added] };
}
