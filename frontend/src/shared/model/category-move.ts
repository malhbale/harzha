import { jsonFieldCount } from "../lib/json-fields.ts";
import { isReservedCategory } from "./product.ts";

export const MAX_CATEGORY_MOVE = 100;

export type CategoryMove = {
  items: { id: string; revision: string }[];
  destination: { kind: "existing"; id: string; revision: string }
    | { kind: "create"; name: string; categoryOrderRevision: string };
};

export type CategoryMoveResult = {
  movedTo: { id: string; name: string; revision: string };
  movedCount: number;
};

function record(value: unknown, fields: number): value is Record<string, unknown> {
  return typeof value === "object" && !!value && !Array.isArray(value) && Object.keys(value).length === fields;
}

// JSON escapes can carry unpaired UTF-16 surrogates through a multipart field.
// SQLite would replace them while encoding the text as UTF-8.
export function validMoveText(value: string) {
  return value.isWellFormed() && !/[\u0000-\u001f\u007f]/u.test(value);
}

function identifier(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 && value.trim() === value && validMoveText(value);
}

function itemRef(value: unknown): value is CategoryMove["items"][number] {
  return record(value, 2) && identifier(value.id) && identifier(value.revision);
}

export function readCategoryMove(raw: string): CategoryMove | undefined {
  if (new TextEncoder().encode(raw).length > 32_768) return;
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return; }
  if (!record(input, 2)) return;
  const { items, destination } = input;
  if (!Array.isArray(items) || !items.length || items.length > MAX_CATEGORY_MOVE ||
      !items.every(itemRef) || new Set(items.map(item => item.id)).size !== items.length ||
      !record(destination, 3) || jsonFieldCount(raw) !== 5 + items.length * 2) return;

  if (destination.kind === "existing") {
    const { id, revision } = destination;
    if (identifier(id) && identifier(revision)) return { items, destination: { kind: "existing", id, revision } };
  }
  if (destination.kind === "create") {
    const { name, categoryOrderRevision } = destination;
    if (typeof name !== "string" || !name.trim() || name.trim().length > 48 || isReservedCategory(name) ||
        !validMoveText(name) || !identifier(categoryOrderRevision)) return;
    return { items, destination: { kind: "create", name: name.trim(), categoryOrderRevision } };
  }
}
