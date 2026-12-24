import { normalizeText, propertyKey, type Product, type ProductAttribute } from "./product.ts";

const numeric = "[+-]?\\d+(?:[.,]\\d+)?";
const unit = "[\\p{L}\\p{S}%][\\p{L}\\p{N}\\p{S}%./^-]*";
const number = new RegExp(`^${numeric}$`, "u");
const attached = new RegExp(`^(${numeric})(${unit})$`, "u");
const measurements = new RegExp(`(?<![\\p{L}\\p{N}.,])(${numeric})( *)(${unit})`, "gu");
const numbers = /\p{L}[\p{L}\d]*|[+-]?\d+(?:[.,]\d+)?/gu;

type Term = { word: string; unit?: string; titleCode?: boolean; wholeWord?: RegExp };
type SearchField = { name: string; value?: string; unit?: string };

const searchText = (value: string) => propertyKey(value).replaceAll("ё", "е");

function measurementText(text: string) {
  return normalizeText(text).replace(/\s*([/·×])\s*/gu, "$1");
}

function unitKey(raw: string) {
  const clean = measurementText(raw).replace(/\.$/u, "");
  // Common Russian byte abbreviations are often typed entirely in lowercase.
  return /^(?:[КМГТПЕ]Б|[кмгтпе]б)$/u.test(clean) ? clean.toLocaleUpperCase("ru") : clean;
}

function hasTextCode(field: SearchField) {
  return !field.unit && (
    /(?:^|\P{L})(?:модель|модели|model)(?=$|\P{L})/iu.test(field.name) ||
    /^\d+\s*x+[sl]$/iu.test(normalizeText(field.value ?? ""))
  );
}

function mentionedUnits(text: string) {
  return [...measurementText(text).matchAll(measurements)].map(match => match[3]);
}

function fieldUnits(fields: SearchField[]) {
  return fields.flatMap(field => [
    ...(field.unit ? [field.unit] : []), ...mentionedUnits(field.value ?? ""), ...mentionedUnits(field.name),
  ]);
}

function wholeWord(word: string) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])`, "u");
}

function searchTerms(query: string, rawUnits: string[], sku = ""): Term[] {
  if (!query.trim() || searchText(query) === sku) return [];
  const units = rawUnits.map(unit => searchText(unitKey(unit)));
  const words = measurementText(query).split(" ");
  const terms: Term[] = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    const key = searchText(word);
    const isNumber = number.test(word);
    const measurement = word.match(attached);
    if (measurement && key !== sku) {
      terms.push({ word: measurement[1], unit: unitKey(measurement[2]) });
      continue;
    }
    if (isNumber && words[index + 1]) {
      const symbol = unitKey(words[index + 1]);
      const symbolKey = searchText(symbol);
      // Route even fragments of a known unit through exact measurement matching.
      // Otherwise "г" would match inside "кг" as an independent search word.
      if (symbolKey && units.some(unit => unit.includes(symbolKey))) {
        terms.push({ word, unit: symbol });
        index++;
        continue;
      }
    }
    if (key === sku) continue;
    // Let a word after a number be independent only if it occurs as a whole word.
    const afterNumber = !isNumber && index > 0 && number.test(words[index - 1]);
    terms.push(afterNumber ? { word: key, wholeWord: wholeWord(key) } : { word: key });
  }
  return terms;
}

export function productSearchTerms(product: Product, query: string, text: string) {
  if (!query.trim()) return [];
  const options = product.options ?? [];
  const fields = [
    ...(product.attributes ?? []), ...options,
    ...options.flatMap(option => option.values.map(({ value }) => ({ name: option.name, value, unit: option.unit }))),
  ];
  const terms = searchTerms(query, [...fieldUnits(fields), ...mentionedUnits(text)], searchText(product.sku ?? ""));
  const units = fieldUnits(fields.filter(field => !hasTextCode(field))).map(unit => searchText(unitKey(unit)));
  return terms.map(term => {
    if (!term.unit) return term;
    const key = searchText(term.unit);
    if (units.includes(key)) return term;
    // An attached code visible in the product title can be a model name.
    const titleCode = matchesMeasurement(product.title, term, (symbol, gap) => !gap && searchText(symbol) === key);
    return titleCode ? { ...term, titleCode } : term;
  });
}

function matchesMeasurement(text: string, term: Term, compare: (symbol: string, gap: string) => boolean = symbol => symbol === term.unit) {
  return [...measurementText(text).matchAll(measurements)].some(([, value, gap, symbol]) =>
    value === term.word && compare(unitKey(symbol), gap),
  );
}

export function matchesText(text: string, term: Term) {
  if (term.unit) {
    if (term.titleCode) {
      const key = searchText(term.unit);
      return matchesMeasurement(text, term, (symbol, gap) => !gap && searchText(symbol) === key);
    }
    return matchesMeasurement(text, term);
  }
  const normalized = searchText(text);
  if (term.wholeWord) return term.wholeWord.test(normalized);
  return number.test(term.word) ? normalized.match(numbers)?.includes(term.word) === true : normalized.includes(term.word);
}

export function matchesSku(sku: string, term: Term) {
  return !term.unit && !number.test(term.word) && matchesText(sku, term);
}

export function matchesField(field: ProductAttribute, term: Term) {
  if (!term.unit) return matchesText(`${field.name} ${field.value} ${field.unit ?? ""}`, term);
  if (field.unit && unitKey(field.unit) === term.unit && matchesText(field.value, { word: term.word })) return true;
  if (hasTextCode(field)) {
    const key = searchText(term.unit);
    return matchesMeasurement(field.value, term, symbol => searchText(symbol) === key);
  }
  return matchesMeasurement(field.value, term);
}

export function matchesChoiceQuery(fields: ProductAttribute[], query: string): boolean {
  if (!query.trim()) return true;
  return searchTerms(query, fieldUnits(fields)).every(term => fields.some(field => matchesField(field, term)));
}
