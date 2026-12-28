import { normalizeText, propertyKey, type ProductAttribute } from "../../shared/model/product.ts";
import { lineError, pastedRows } from "./pasted-rows.ts";
import { MAX_PROPERTIES, propertyErrors } from "./product-properties-model.ts";

export type PropertyListEntry = { property: ProductAttribute; index?: number };

function manualFields(line: string) {
  const divider = line.search(/[:;]/u);
  return line[divider] === ":" ? [line.slice(0, divider), line.slice(divider + 1)] : line.split(";");
}

const unitStart = /^[\p{L}\p{Sc}\p{So}°%‰‱′″"']/u;

// Only reuse a unit explicitly given by the seller. Free text like “150 г”
// remains a single value when neither the target nor the table has a unit.
function withoutRepeatedUnit(value: string, unit: string) {
  if (!unit || !value.endsWith(unit)) return value;
  const before = value.slice(0, -unit.length);
  if (!before.endsWith(" ") && !unitStart.test(unit)) return value;
  const prefix = before.trimEnd();
  return /\p{N}$/u.test(prefix) || (before.endsWith(" ") && /\p{N}/u.test(prefix)) ? prefix : value;
}

function hasUnitSuffix(value: string) {
  // Only test the start of a second suffix. A compound unit may contain
  // spaces, exponents or parentheses. Numeric ranges and dimensions are
  // still valid values for a single declared unit.
  const numbers = value.replace(/(\p{N}) ?(?:[хx]|на|до|по|или|и|[eе]) ?[+−–-]? ?(?=\p{N})/giu, "$1 ");
  return numbers.split(/\p{N} ?(?:[(\[] ?)?/u).slice(1).some(suffix => unitStart.test(suffix));
}

export function readPropertyList(
  text: string,
  properties: readonly ProductAttribute[],
  optionNames: readonly string[],
): { rows: PropertyListEntry[] } | { error: string; line?: number } {
  const rows: PropertyListEntry[] = [];
  const seen = new Set<string>();
  const empty: number[] = [];
  let total = properties.length;
  properties.forEach(({ name, value, unit }, index) => {
    if (!name.trim() && !value.trim() && !unit?.trim()) empty.push(index);
  });

  for (const record of pastedRows(text)) {
    if ("error" in record) return record;
    const { lineNumber, raw } = record;
    const fields = record.cells ?? manualFields(raw);
    if (fields.length < 2 || fields.length > 3) {
      return lineError(lineNumber, "Укажите «Название: значение» или вставьте два или три столбца.");
    }

    const [name, rawValue, supplied = ""] = fields.map(normalizeText);
    if ([name, rawValue, supplied].some(field => /[\p{Cc}\p{Cs}]/u.test(field))) {
      return lineError(lineNumber, "Удалите служебные символы из текста.");
    }
    const key = propertyKey(name);
    if (!key) return lineError(lineNumber, "Введите название.");
    if (seen.has(key)) return lineError(lineNumber, "Название уже есть в списке.");
    const match = properties.findIndex(property => propertyKey(property.name) === key);
    const target = properties[match];
    if (target?.value.trim()) return lineError(lineNumber, "Поле уже заполнено. Измените его в карточке.");
    if (target && properties.some((property, i) => i !== match && propertyKey(property.name) === key)) {
      return lineError(lineNumber, `В карточке несколько строк «${name}». Уберите повтор перед вставкой.`);
    }

    const previous = normalizeText(target?.unit ?? "");
    const unit = supplied || previous;
    const value = withoutRepeatedUnit(rawValue, unit);
    const property = { name: target ? normalizeText(target.name) : name, value, ...(unit && { unit }) };
    const error = propertyErrors([property], optionNames)[0];
    const message = error.name || error.value || error.unit;
    if (message) return lineError(lineNumber, message);
    if (previous && supplied && supplied !== previous) {
      return lineError(lineNumber, `В карточке указано «${previous}». Проверьте единицу.`);
    }
    if (unit && hasUnitSuffix(value)) {
      return lineError(lineNumber, `Единица уже указана отдельно («${unit}»). Введите значение без неё.`);
    }
    const index = target ? match : empty.shift();
    if (index === undefined && ++total > MAX_PROPERTIES) {
      return lineError(lineNumber, `Всего можно добавить до ${MAX_PROPERTIES} характеристик.`);
    }
    seen.add(key);
    rows.push(index === undefined ? { property } : { property, index });
  }
  return rows.length ? { rows } : { error: "Введите хотя бы одну характеристику." };
}
