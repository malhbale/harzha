import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import sharp from "sharp";
import { createPhotoHandler, makeThumbnail } from "../app/api/catalog/[photo]/serve.ts";
import { catalogPhotoSources, catalogPhotoWidths } from "../src/shared/model/catalog-photo.ts";

const photo = "/api/catalog/old-photo";
const url = "https://example.test" + photo;
const request = (query = "", method = "GET", signal?: AbortSignal) =>
  new Request(url + query, { method, signal });
const source = () => sharp({
  create: { width: 400, height: 200, channels: 4, background: { r: 220, g: 90, b: 10, alpha: 0.6 } },
});

function check(response: Response, status: number) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  if (status === 200) assert.equal(response.headers.get("Content-Type"), "image/webp");
  else assert.equal(response.body, null);
}

test("the browser requests only bounded same-origin catalogue thumbnails", () => {
  for (const src of ["/demo/book.webp", "blob:https://example.test/mock", "https://example.test/a.webp", "/api/catalog/"]) {
    assert.deepEqual(catalogPhotoSources(src), { src });
  }
  assert.equal(catalogPhotoSources(photo).src, photo + "?w=384");
  assert.equal(catalogPhotoSources(photo, 192).src, photo + "?w=192");
  for (const limit of catalogPhotoWidths) {
    const { srcSet } = catalogPhotoSources(photo, limit);
    const candidates = catalogPhotoWidths.filter(width => width <= limit);
    assert.deepEqual(srcSet?.split(", "), candidates.map(width => photo + "?w=" + width + " " + width + "w"));
  }
});

test("photo GET preserves original bytes and HEAD checks visibility without fetching a blob", async () => {
  const bytes = await source().webp().toBuffer();
  let reads = 0;
  let visible = true;
  const catalog = {
    canViewPhoto: (id: string) => visible && id === "old-photo",
    photo(id: string) { reads++; return this.canViewPhoto(id) ? bytes : undefined; },
  };
  const serve = createPhotoHandler({ currentShop: async () => undefined, catalog: () => catalog });
  for (const query of ["", "?w=192"]) {
    const head = await serve(request(query, "HEAD"), "old-photo");
    check(head, 200);
    assert.equal(head.body, null);
  }
  for (const query of ["?w", "?w=-1", "?w=0", "?w=192px", "?w=0192", "?w=128.0", "?w=1e2",
    "?w=+128", "?w=2000", "?w=123", "?w=128&w=128", "?w=128&%77=256"]) {
    check(await serve(request(query), "old-photo"), 400);
    check(await serve(request(query, "HEAD"), "old-photo"), 400);
  }
  assert.equal(reads, 0);
  const original = await serve(request(), "old-photo");
  check(original, 200);
  assert.deepEqual(Buffer.from(await original.arrayBuffer()), bytes);
  for (const width of catalogPhotoWidths) {
    const thumbnail = await serve(request("?w=" + width), "old-photo");
    check(thumbnail, 200);
    const data = Buffer.from(await thumbnail.arrayBuffer());
    const info = await sharp(data).metadata();
    assert.equal(info.format, "webp");
    assert.ok(info.hasAlpha);
    assert.equal(info.width, Math.min(400, width));
    assert.equal(info.height, info.width / 2);
    if (width >= 400) assert.deepEqual(data, bytes);
  }
  visible = false;
  for (const method of ["HEAD", "GET"]) for (const query of ["", "?w=192"]) {
    check(await serve(request(query, method), "old-photo"), 404);
    check(await serve(request(query, method), "missing"), 404);
  }
});

test("WebP orientation precedes resize, and invalid or oversized material is not returned as a thumbnail", async () => {
  const rotated = await source().withMetadata({ orientation: 6 }).webp().toBuffer();
  const upright = await makeThumbnail(rotated, 128);
  const info = await sharp(upright).metadata();
  assert.deepEqual([info.width, info.height, info.orientation], [128, 256, undefined]);
  const tooLarge = await sharp({ create: { width: 2001, height: 2000, channels: 3, background: "blue" } }).webp().toBuffer();
  const frames = Buffer.concat([Buffer.alloc(64 * 64 * 3, 0), Buffer.alloc(64 * 64 * 3, 255)]);
  const animated = await sharp(frames, { raw: { width: 64, height: 128, channels: 3, pageHeight: 64 } })
    .webp({ delay: [100, 100] }).toBuffer();
  assert.equal((await sharp(animated).metadata()).pages, 2);
  const invalid = [new Uint8Array([0, 1, 2]), new Uint8Array(8 * 1024 * 1024 + 1), tooLarge, animated, await source().png().toBuffer()];
  for (const bytes of invalid) {
    const serve = createPhotoHandler({
      currentShop: async () => "books",
      catalog: () => ({ photo: () => bytes, canViewPhoto: () => true }),
    });
    check(await serve(request("?w=128"), "legacy"), 422);
  }
});

test("withdrawal, replacement and session revocation during conversion all prevent a late response", async () => {
  for (const reason of ["unpublish", "replace", "logout", "change owner"]) {
    let viewer: string | undefined = "books";
    let bytes: Uint8Array | undefined = new Uint8Array([1, 2]);
    const serve = createPhotoHandler({
      currentShop: async () => viewer,
      catalog: () => ({
        photo: (_, who) => who === "books" ? bytes : undefined,
        canViewPhoto: (_, who) => who === "books" && !!bytes,
      }),
      thumbnail: async () => {
        if (reason === "unpublish") bytes = undefined;
        if (reason === "replace") bytes = new Uint8Array([3, 4]);
        if (reason === "logout") viewer = undefined;
        if (reason === "change owner") viewer = "other";
        return new Uint8Array([1]);
      },
    });
    check(await serve(request("?w=192"), "old-cover"), 404);
  }
});

test("long grids limit parallel decoding, drop cancelled work and release slots on errors", async () => {
  let reads = 0;
  let started = 0;
  const gate = Promise.withResolvers<void>();
  const bytes = new Uint8Array([1]);
  const serve = createPhotoHandler({
    currentShop: async () => undefined,
    catalog: () => ({ canViewPhoto: () => true, photo: () => { reads++; return bytes; } }),
    thumbnail: async () => {
      const first = started++ === 0;
      await gate.promise;
      if (first) throw new Error("malformed fixture");
      return bytes;
    },
  });
  const active = Array.from({ length: 4 }, (_, i) => serve(request("?w=128"), "active-" + i));
  const controller = new AbortController();
  const pending = Array.from({ length: 64 }, (_, i) => serve(request("?w=128", "GET", controller.signal), "pending-" + i));
  await setImmediate();
  assert.equal(started, 4);
  assert.equal(reads, 4);
  const full = await serve(request("?w=128"), "test");
  check(full, 503);
  assert.equal(full.headers.get("Retry-After"), "1");
  controller.abort();
  for (const response of await Promise.all(pending)) check(response, 503);
  const next = serve(request("?w=128"), "test");
  gate.resolve();
  const responses = await Promise.all(active);
  check(responses[0], 422);
  for (const response of responses.slice(1)) check(response, 200);
  check(await next, 200);
  assert.equal(started, 5);
});

test("concurrent guests share only the current encoding, with individual cancellation and fresh access checks", async () => {
  const started = Promise.withResolvers<void>();
  const gate = Promise.withResolvers<void>();
  const publicPhoto = new Uint8Array([5]);
  const privatePhoto = new Uint8Array([9]);
  let publicVisible = true;
  let viewer: string | undefined;
  let count = 0;
  const serve = createPhotoHandler({
    currentShop: async () => viewer,
    catalog: () => ({
      canViewPhoto: (_, who) => !!who || publicVisible,
      photo: (_, who) => who ? privatePhoto : publicVisible ? publicPhoto : undefined,
    }),
    thumbnail: async bytes => {
      count++;
      started.resolve();
      await gate.promise;
      return bytes;
    },
  });
  const controller = new AbortController();
  const first = serve(request("?w=384", "GET", controller.signal), "old-photo");
  await started.promise;
  const second = serve(request("?w=384"), "old-photo");
  const third = serve(request("?w=640"), "old-photo");
  await setImmediate();
  assert.equal(count, 2);
  viewer = "seller";
  const owner = serve(request("?w=384"), "old-photo");
  await setImmediate();
  assert.equal(count, 3);
  controller.abort();
  gate.resolve();
  check(await first, 503);
  assert.deepEqual(new Uint8Array(await (await second).arrayBuffer()), publicPhoto);
  check(await third, 200);
  assert.deepEqual(new Uint8Array(await (await owner).arrayBuffer()), privatePhoto);

  viewer = undefined;
  check(await serve(request("?w=384"), "old-photo"), 200);
  assert.equal(count, 4);
  publicVisible = false;
  check(await serve(request("?w=384"), "old-photo"), 404);
  assert.equal(count, 4);
});

test("sharing never bypasses a visibility or legacy source change, even for an already admitted guest", async () => {
  const gate = Promise.withResolvers<void>();
  let count = 0;
  let visible = true;
  let bytes = new Uint8Array([4]);
  const serve = createPhotoHandler({
    currentShop: async () => undefined,
    catalog: () => ({ canViewPhoto: () => visible, photo: () => visible ? bytes : undefined }),
    thumbnail: async value => {
      count++;
      await gate.promise;
      return value;
    },
  });
  const waiting = Array.from({ length: 65 }, () => serve(request("?w=192"), "clash"));
  await setImmediate();
  assert.equal(count, 1);
  check(await serve(request("?w=192"), "clash"), 503);
  visible = false;
  check(await serve(request("?w=192"), "clash"), 404);
  visible = true;
  bytes = new Uint8Array([7]);
  gate.resolve();
  for (const result of await Promise.all(waiting)) check(result, 404);
  const fresh = await serve(request("?w=192"), "clash");
  check(fresh, 200);
  assert.deepEqual(new Uint8Array(await fresh.arrayBuffer()), bytes);
  assert.equal(count, 2);
});

test("aborted guests free their places immediately while a shared conversion is still running", async () => {
  const gate = Promise.withResolvers<void>();
  let count = 0;
  let cancelled = 0;
  const bytes = new Uint8Array([5]);
  const serve = createPhotoHandler({
    currentShop: async () => undefined,
    catalog: () => ({ photo: () => bytes, canViewPhoto: () => true }),
    thumbnail: async value => {
      count++;
      await gate.promise;
      return value;
    },
  });
  const first = serve(request("?w=384"), "photo");
  const controller = new AbortController();
  const followers = Array.from({ length: 64 }, () =>
    serve(request("?w=384", "GET", controller.signal), "photo").then(response => {
      check(response, 503);
      cancelled++;
    }));
  await setImmediate();
  check(await serve(request("?w=384"), "photo"), 503);
  controller.abort();
  const next = serve(request("?w=384"), "photo");
  await setImmediate();
  const beforeRelease = cancelled;
  gate.resolve();
  await Promise.all(followers);
  check(await first, 200);
  check(await next, 200);
  assert.equal(beforeRelease, 64);
  assert.equal(count, 1);
});

test("requests joining a running job after queuing do not occupy extra encoder slots", async () => {
  const block = Promise.withResolvers<void>();
  const shared = Promise.withResolvers<void>();
  const starts: number[] = [];
  const serve = createPhotoHandler({
    currentShop: async () => undefined,
    catalog: () => ({ photo: id => new Uint8Array([Number(id)]), canViewPhoto: () => true }),
    thumbnail: async value => {
      starts.push(value[0]);
      if (value[0] < 4) await block.promise;
      if (value[0] === 4) await shared.promise;
      return value;
    },
  });
  const all = [0, 1, 2, 3, 4, 4, 4, 4, 5].map(id => serve(request("?w=384"), String(id)));
  await setImmediate();
  assert.deepEqual(starts, [0, 1, 2, 3]);
  block.resolve();
  await setImmediate();
  const whileEncoding = [...starts];
  shared.resolve();
  for (const response of await Promise.all(all)) check(response, 200);
  assert.deepEqual(whileEncoding, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(starts, whileEncoding);
});
