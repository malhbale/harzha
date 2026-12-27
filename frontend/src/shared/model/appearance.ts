export type Accent = "coral" | "olive";

export type StorePresentation = {
  layout: "grid" | "list";
  ratio: "adaptive" | "square" | "portrait";
  fit: "contain" | "cover";
  corners: "rounded" | "straight";
  coverMode: "carousel" | "banner" | "hidden";
  coverFocus: "top" | "center" | "bottom";
  announcement: string;
  featured: string[];
};

export const defaultPresentation: StorePresentation = {
  layout: "grid",
  ratio: "adaptive",
  fit: "contain",
  corners: "rounded",
  coverMode: "carousel",
  coverFocus: "center",
  announcement: "",
  featured: [],
};

function oneOf<T extends string>(value: unknown, choices: readonly T[]): value is T {
  return typeof value === "string" && choices.some(choice => choice === value);
}

export const MAX_PINNED_PRODUCTS = 3;
export const MAX_ANNOUNCEMENT_LENGTH = 100;

// JSON.parse keeps the last value of a repeated name. The accepted format
// is flat (the only collection is a list of IDs), so each unquoted colon
// must correspond to one distinct validated field, including escaped names.
export function readPresentationPatch(raw: string): Partial<StorePresentation> | undefined {
  if (new TextEncoder().encode(raw).length > 4096) return;
  let patch: Partial<StorePresentation> | undefined;
  try { patch = presentationPatch(JSON.parse(raw)); } catch { return; }
  if (!patch) return;
  let quoted = false;
  let fields = 0;
  for (let i = 0; i < raw.length; i++) {
    if (quoted && raw[i] === "\\") i++;
    else if (raw[i] === '"') quoted = !quoted;
    else if (!quoted && raw[i] === ":") fields++;
  }
  return fields === Object.keys(patch).length ? patch : undefined;
}

export function presentationPatch(input: unknown): Partial<StorePresentation> | undefined {
  if (!input || Array.isArray(input) || typeof input !== "object") return;
  const patch: Partial<StorePresentation> = {};
  for (const [key, value] of Object.entries(input)) {
    switch (key) {
      case "layout":
        if (!oneOf(value, ["grid", "list"] as const)) return;
        patch.layout = value;
        break;
      case "ratio":
        if (!oneOf(value, ["adaptive", "square", "portrait"] as const)) return;
        patch.ratio = value;
        break;
      case "fit":
        if (!oneOf(value, ["contain", "cover"] as const)) return;
        patch.fit = value;
        break;
      case "corners":
        if (!oneOf(value, ["rounded", "straight"] as const)) return;
        patch.corners = value;
        break;
      case "coverMode":
        if (!oneOf(value, ["carousel", "banner", "hidden"] as const)) return;
        patch.coverMode = value;
        break;
      case "coverFocus":
        if (!oneOf(value, ["top", "center", "bottom"] as const)) return;
        patch.coverFocus = value;
        break;
      case "announcement":
        if (typeof value !== "string" || value.length > MAX_ANNOUNCEMENT_LENGTH || /[\u0000-\u001f\u007f]/u.test(value)) return;
        patch.announcement = value.trim();
        break;
      case "featured":
        if (!Array.isArray(value) || value.length > MAX_PINNED_PRODUCTS || new Set(value).size !== value.length ||
            !value.every(id => typeof id === "string" && !!id.trim() && id === id.trim() && id.length <= 128)) return;
        patch.featured = [...value];
        break;
      default: return;
    }
  }
  return patch;
}

export type Appearance = {
  background: string;
  presentation?: StorePresentation;
  accent?: Accent;
  headline?: string;
  cover?: string;
  logo?: string;
};

export type ShopSettings = {
  description: string;
  deliveryInfo: string;
  whatsappPhone: string;
  telegramUsername: string;
};
