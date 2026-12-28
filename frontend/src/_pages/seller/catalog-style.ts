import type { Accent, StorePresentation } from "../../shared/model/appearance.ts";

type CardStyle = Pick<StorePresentation, "layout" | "ratio" | "fit" | "corners">;
export type CatalogStyle = CardStyle & { background: string; accent: Accent };
export type StyleTemplate = { title: string; hint: string; sample: string; style: CatalogStyle };

export const hexColor = /^#[a-f0-9]{6}$/i;

export const colorPresets = [
  { title: "Светлый", background: "#f8f9fb", accent: "coral", sample: "#ca3929", hint: "Коралловый акцент" },
  { title: "Песочный", background: "#e8dfd3", accent: "coral", sample: "#ca3929", hint: "Коралловый акцент" },
  { title: "Шалфей", background: "#d9e3d4", accent: "olive", sample: "#486330", hint: "Оливковый акцент" },
  { title: "Графит", background: "#191b18", accent: "coral", sample: "#ff8975", hint: "Коралловый акцент" },
] as const;

function template(title: string, hint: string, palette: typeof colorPresets[number], cards: CardStyle): StyleTemplate {
  const { background, accent, sample } = palette;
  return { title, hint, sample, style: { background, accent, ...cards } };
}

const [light, sand, sage, graphite] = colorPresets;
export const styleTemplates: readonly StyleTemplate[] = [
  template("Классика", "Сетка · Авто", light, { layout: "grid", ratio: "adaptive", fit: "contain", corners: "rounded" }),
  template("Меню", "Список · Квадрат", sage, { layout: "list", ratio: "square", fit: "contain", corners: "rounded" }),
  template("Лукбук", "Сетка · Портрет", graphite, { layout: "grid", ratio: "portrait", fit: "cover", corners: "straight" }),
  template("Галерея", "Сетка · Квадрат", sand, { layout: "grid", ratio: "square", fit: "cover", corners: "rounded" }),
];

// Copy only visual settings, including when restoring a previous look. Seller
// content and images can have independent unsaved edits or new server values.
export function catalogStyle(background: string, accent: Accent, cards: CardStyle): CatalogStyle {
  const { layout, ratio, fit, corners } = cards;
  return { background: hexColor.test(background) ? background.toLowerCase() : background, accent, layout, ratio, fit, corners };
}

export function sameStyle(a: CatalogStyle, b: CatalogStyle) {
  return a.background === b.background && a.accent === b.accent && a.layout === b.layout &&
    a.ratio === b.ratio && a.fit === b.fit && a.corners === b.corners;
}

// An undo should remove only the template's contribution. Keep explicit
// manual choices made after it, without copying content into the style.
export function keepManualStyle(before: CatalogStyle | undefined, patch: Partial<CatalogStyle>) {
  if (!before) return;
  const next = { ...before, ...patch };
  return catalogStyle(next.background, next.accent, next);
}

export type StyleHistory = { previous: CatalogStyle; applied: CatalogStyle };

// History belongs to the mounted editor. A fresh server appearance invalidates
// the suggestion if the displayed settings no longer match our last save.
export function previousStyle(history: StyleHistory | undefined, saved: CatalogStyle) {
  if (!history || !sameStyle(history.applied, saved) || sameStyle(history.previous, saved)) return;
  return history.previous;
}
