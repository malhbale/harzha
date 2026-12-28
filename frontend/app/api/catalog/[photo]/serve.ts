import sharp from "sharp";
import { catalogPhotoWidths, type CatalogPhotoWidth } from "../../../../src/shared/model/catalog-photo.ts";

type Catalog = {
  photo: (id: string, viewer?: string) => Uint8Array | undefined;
  canViewPhoto: (id: string, viewer?: string) => boolean;
};

type Dependencies = {
  currentShop: () => Promise<string | undefined>;
  catalog: () => Catalog;
  thumbnail?: (bytes: Uint8Array, width: CatalogPhotoWidth) => Promise<Uint8Array>;
};

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const imageHeaders = { ...privateHeaders, "Content-Type": "image/webp" };

function failure(status: 400 | 404 | 422 | 503) {
  const headers = status === 503 ? { ...privateHeaders, "Retry-After": "1" } : privateHeaders;
  return new Response(null, { status, headers });
}

// Uploaded images are single-frame WebP. The largest stored cover is 2000×1600.
// Do not crop here: the seller's fit and cover position are set by the UI.
export async function makeThumbnail(bytes: Uint8Array, width: CatalogPhotoWidth) {
  if (bytes.byteLength > 8 * 1024 * 1024) throw new RangeError("Photo exceeds the size limit");
  const source = sharp(bytes, { limitInputPixels: 4_000_000, failOn: "error" });
  const info = await source.metadata();
  if (info.format !== "webp" || (info.pages ?? 1) !== 1) throw new TypeError("Expected a single WebP image");
  if (info.width <= width && (!info.orientation || info.orientation === 1)) return bytes;
  return source.autoOrient().resize({ width, withoutEnlargement: true })
    .webp({ quality: 82, effort: 3 }).timeout({ seconds: 3 }).toBuffer();
}

// A large grid can request many photos together. Queue short callbacks, never
// the SQLite blobs, and release a place on every exit including failed decodes.
function thumbnailQueue() {
  let active = 0;
  const waiting = new Set<() => void>();

  function acquire(signal: AbortSignal) {
    if (signal.aborted) return false;
    if (active < 4) {
      active++;
      return true;
    }
    if (waiting.size >= 64) return false;
    return new Promise<boolean>(resolve => {
      function finish(accepted: boolean) {
        waiting.delete(start);
        signal.removeEventListener("abort", cancel);
        clearTimeout(timer);
        resolve(accepted);
      }
      const start = () => finish(true);
      const cancel = () => finish(false);
      const timer = setTimeout(cancel, 5000);
      waiting.add(start);
      signal.addEventListener("abort", cancel, { once: true });
    });
  }

  function release() {
    const next = waiting.values().next().value;
    if (next) next();
    else active--;
  }

  return { acquire, release };
}

type Rendition = { original: Uint8Array; resized?: Uint8Array };
type Reader = (result: Rendition | "busy") => void;

export function createPhotoHandler({ currentShop, catalog, thumbnail = makeThumbnail }: Dependencies) {
  const queue = thumbnailQueue();
  const active = new Map<string, Set<Reader>>();
  let followers = 0;

  // Remove a disconnected guest immediately. Attaching a .then() per request
  // would retain those requests until encoding finished, even after abort.
  function join(readers: Set<Reader>, signal: AbortSignal) {
    if (signal.aborted || followers >= 64) return "busy" as const;
    return new Promise<Rendition | "busy">(resolve => {
      const finish: Reader = result => {
        readers.delete(finish);
        signal.removeEventListener("abort", cancel);
        followers--;
        resolve(result);
      };
      const cancel = () => finish("busy");
      readers.add(finish);
      followers++;
      signal.addEventListener("abort", cancel, { once: true });
    });
  }

  async function render(photos: Catalog, id: string, width: CatalogPhotoWidth, viewer: string | undefined, signal: AbortSignal) {
    // Only guest requests share an active job. No images or permissions are
    // stored after it completes. Every reader rechecks access below.
    const key = viewer === undefined ? JSON.stringify([id, width]) : undefined;
    const existing = key && active.get(key);
    if (existing) return join(existing, signal);

    const slot = queue.acquire(signal);
    const acquired = typeof slot === "boolean" ? slot : await slot;
    if (!acquired) return "busy" as const;
    try {
      if (signal.aborted) return "busy" as const;
      // Another copy may have started while this request was waiting for a slot.
      const queued = key && active.get(key);
      if (queued) return join(queued, signal);
      const original = photos.photo(id, viewer);
      if (!original) return;
      const readers = new Set<Reader>();
      if (key) active.set(key, readers);
      try {
        const resized = await thumbnail(original, width).catch(() => undefined);
        const result = { original, resized };
        for (const finish of readers) finish(result);
        return result;
      } finally {
        if (key) active.delete(key);
      }
    } finally {
      queue.release();
    }
  }

  return async function servePhoto(request: Request, id: string) {
    const requested = new URL(request.url).searchParams.getAll("w");
    const width = catalogPhotoWidths.find(size => String(size) === requested[0]);
    if (requested.length && (requested.length !== 1 || !width)) return failure(400);

    const viewer = await currentShop();
    const photos = catalog();
    if (request.method === "HEAD") {
      return photos.canViewPhoto(id, viewer) ? new Response(null, { headers: imageHeaders }) : failure(404);
    }
    if (!width) {
      const original = photos.photo(id, viewer);
      return original ? new Response(new Uint8Array(original), { headers: imageHeaders }) : failure(404);
    }

    if (!photos.canViewPhoto(id, viewer)) return failure(404);
    const result = await render(photos, id, width, viewer, request.signal);
    if (result === "busy" || request.signal.aborted) return failure(503);
    if (!result) return failure(404);

    // Check each reader separately, even for simultaneous public requests.
    // The session, visibility or bytes under a legacy ID may have changed.
    const current = photos.photo(id, viewer ? await currentShop() : undefined);
    if (!current || Buffer.compare(current, result.original) !== 0) return failure(404);
    if (!result.resized) return failure(422);
    return new Response(new Uint8Array(result.resized), { headers: imageHeaders });
  };
}
