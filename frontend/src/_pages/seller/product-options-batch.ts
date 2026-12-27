import { normalizeText } from "../../shared/model/product.ts";
import {
  combinationKey, MAX_COMBINATIONS, MAX_OPTION_VALUE, newCombination, type OptionsDraft,
} from "./product-options-model.ts";

function emptyVariant({ variants }: OptionsDraft) {
  return variants.length === 1 && variants[0].values.every(value => !normalizeText(value)) ? variants[0] : undefined;
}

export function batchCapacity(draft: OptionsDraft) {
  return MAX_COMBINATIONS - draft.variants.length + Number(!!emptyVariant(draft));
}

export function readVariantList(text: string, draft: OptionsDraft): { values: string[][] } | { error: string } {
  const count = draft.options.length;
  const capacity = batchCapacity(draft);
  const existing = new Set(draft.variants.map(row => combinationKey(row.values, count)));
  const values: string[][] = [];
  for (const [index, line] of text.split(/\r\n?|\n/u).entries()) {
    if (!line.trim()) continue;
    const columns = line.includes("\t") ? line.split("\t") : count === 1 ? [line] : line.split(";");
    const row = columns.map(normalizeText);
    const key = combinationKey(row, count);
    const prefix = `Строка ${index + 1}. `;
    if (row.length !== count) return {
      error: prefix + (count === 1 ? "Вставьте только один столбец таблицы." : `Укажите ${count} значения через «;».`),
    };
    if (!key) return { error: prefix + "Заполните все значения." };
    if (row.some(value => value.length > MAX_OPTION_VALUE)) {
      return { error: prefix + `В каждом значении должно быть до ${MAX_OPTION_VALUE} символов.` };
    }
    if (existing.has(key)) return { error: prefix + "Такой вариант уже есть." };
    if (values.length >= capacity) return { error: prefix + `Всего можно добавить до ${MAX_COMBINATIONS} вариантов.` };
    existing.add(key);
    values.push(row);
  }
  return values.length ? { values } : { error: "Введите хотя бы один вариант." };
}

export function appendVariantList(draft: OptionsDraft, values: string[][], newKey: () => string) {
  const placeholder = emptyVariant(draft);
  const added = values.map((row, index) => {
    const variant = index === 0 && placeholder ? placeholder : newCombination(newKey(), draft.options.length);
    return { ...variant, values: row };
  });
  return { added, variants: [...(placeholder ? [] : draft.variants), ...added] };
}
