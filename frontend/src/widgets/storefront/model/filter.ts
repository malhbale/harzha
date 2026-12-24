import {
  normalizeText, propertyKey, valueKey, variantPrice, variantProperties,
  type Product, type ProductAttribute, type ProductVariant,
} from "../../../shared/model/product.ts";
import { matchesField, matchesSku, matchesText, productSearchTerms } from "../../../shared/model/product-search.ts";

export type CatalogSelection = Readonly<Record<string, string>>;

interface FacetValue {
  key: string;
  value: string;
}

export interface CatalogFacet {
  key: string;
  name: string;
  unit?: string;
  values: FacetValue[];
}

function facetKey(field: Pick<ProductAttribute, "name" | "unit">) {
  return JSON.stringify([propertyKey(field.name), normalizeText(field.unit ?? "")]);
}

function facetFields(attributes: ProductAttribute[], choices: ProductAttribute[]) {
  // A matching descriptive field must not mask a different value on the selectable axis.
  const choiceKeys = new Set(choices.map(facetKey));
  return [...choices, ...attributes.filter(field => !choiceKeys.has(facetKey(field)))];
}

export function matchingVariant(product: Product, query: string, filters: CatalogSelection | string) {
  const selection = typeof filters === "string" ? [] : Object.entries(filters);
  const legacySize = typeof filters === "string" ? filters : "";
  const attributes = product.attributes ?? [];
  const productText = [product.title, product.description, product.category].join(" ");
  const terms = productSearchTerms(product, query, productText);
  const rows = product.variants.map(variant => ({
    variant, choices: terms.length || selection.length ? variantProperties(product, variant) : [],
  }));
  const variantTerms = terms.filter(term => {
    // When the query mentions a selectable value, keep it attached to the variant even
    // if the seller has also mentioned that value in the product description.
    if (rows.some(({ choices }) => choices.some(field => matchesField(field, term)))) return true;
    if (matchesSku(product.sku ?? "", term)) return false;
    return !matchesText(productText, term) && !attributes.some(field => matchesField(field, term));
  });

  let match: ProductVariant | undefined;
  for (const { variant, choices } of rows) {
    if (!variant.inStock || (legacySize && variant.size !== legacySize)) continue;
    if (match && variantPrice(product, match) <= variantPrice(product, variant)) continue;
    if (!variantTerms.every(term => choices.some(field => matchesField(field, term)))) continue;
    if (selection.length) {
      const fields = facetFields(attributes, choices);
      if (!selection.every(([key, value]) => fields.some(field => facetKey(field) === key && valueKey(field.value) === value))) continue;
    }
    match = variant;
  }
  // Visitors can still find a sold-out product by its description, but not by unavailable choices.
  return match ?? (!selection.length && !legacySize && !variantTerms.length ? product.variants[0] : undefined);
}

export function catalogMatches(products: Product[], category: string | null, query: string, filters: CatalogSelection | string) {
  return products.flatMap(product => {
    if (category !== null && product.category !== category) return [];
    const variant = matchingVariant(product, query, filters);
    return variant ? [{ product, variant }] : [];
  });
}

export function filterProducts(products: Product[], category: string, query: string, size: string) {
  return catalogMatches(products, category === "Все" ? null : category, query, size).map(({ product }) => product);
}

export function catalogFacets(products: Product[], category: string | null): CatalogFacet[] {
  const facets = new Map<string, { name: string; unit?: string; values: Map<string, string> }>();
  for (const product of products) {
    if (category !== null && product.category !== category) continue;
    for (const variant of product.variants) {
      if (!variant.inStock) continue;
      for (const field of facetFields(product.attributes ?? [], variantProperties(product, variant))) {
        const value = valueKey(field.value);
        if (!value) continue;
        const key = facetKey(field);
        if (!facets.has(key)) facets.set(key, { name: field.name, unit: field.unit, values: new Map() });
        const facet = facets.get(key)!;
        if (!facet.values.has(value)) facet.values.set(value, field.value);
      }
    }
  }
  return [...facets.entries()].flatMap(([key, { name, unit, values }]) => values.size < 2 ? [] : [{
    key, name, unit, values: [...values.entries()].map(([key, value]) => ({ key, value })),
  }]);
}

export function retainCatalogFilters(selection: CatalogSelection, facets: CatalogFacet[]): CatalogSelection {
  return Object.fromEntries(facets.flatMap(facet =>
    facet.values.some(value => value.key === selection[facet.key]) ? [[facet.key, selection[facet.key]]] : [],
  ));
}
