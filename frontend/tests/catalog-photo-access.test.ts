import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { catalog } from "../src/entities/seller/catalog.ts";

const shop = "stationery";
const other = "studio";
const background = "#c2bbad";
const main = new Uint8Array([1]);
const gallery = new Uint8Array([2]);
const cover = new Uint8Array([3]);
const logo = new Uint8Array([4]);

function fixture(t: TestContext) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL);
    INSERT INTO sellers VALUES ('stationery','',X''), ('studio','',X'');
  `);
  return { db, c: catalog(db) };
}

function product(fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    title: "Блокнот", category: "Блокноты", price: "1500,50", productMode: "simple", attributes: "[]", stock: "0", ...fields,
  })) form.set(field, value);
  return form;
}

function photoId(url: string | undefined) {
  assert.ok(url);
  return url.split("/").at(-1)!;
}

type Photo = [id: string, bytes: Uint8Array];

function expectAccess(c: ReturnType<typeof catalog>, access: "public" | "owner" | "none", ...photos: Photo[]) {
  for (const [id, bytes] of photos) {
    for (const viewer of [undefined, shop, other]) {
      const allowed = access === "public" || (access === "owner" && viewer === shop);
      const description = `${id}, ${viewer ?? "guest"}, ${access}`;
      assert.equal(c.canViewPhoto(id, viewer), allowed, description);
      assert.deepEqual(c.photo(id, viewer), allowed ? bytes : undefined, description);
    }
  }
}

test("photo reads and access checks agree when listing and shop visibility changes", t => {
  const { c } = fixture(t);
  assert.equal(c.save(shop, product(), main, [gallery]), undefined);
  assert.equal(c.save(shop, product({ title: "Черновик", draft: "true" }), main, [gallery]), undefined);
  assert.equal(c.saveAppearance(shop, background, { cover, logo }), undefined);
  const [draft, live] = c.editorItems(shop);
  const appearance = c.appearance(shop);
  const activePhotos: Photo[] = [[photoId(live.image), main], [photoId(live.gallery?.[0]), gallery]];
  const draftPhotos: Photo[] = [[photoId(draft.image), main], [photoId(draft.gallery?.[0]), gallery]];
  const coverPhoto: Photo = [photoId(appearance.cover), cover];
  const logoPhoto: Photo = [photoId(appearance.logo), logo];

  expectAccess(c, "owner", ...activePhotos, ...draftPhotos, coverPhoto, logoPhoto);
  assert.equal(c.publish(shop, true), undefined);
  expectAccess(c, "public", ...activePhotos, coverPhoto, logoPhoto);
  expectAccess(c, "owner", ...draftPhotos);

  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, undefined, { coverMode: "hidden" }), undefined);
  expectAccess(c, "owner", coverPhoto);
  expectAccess(c, "public", logoPhoto);
  assert.equal(c.setDraft(shop, draft.id, false, draft.revision), undefined);
  expectAccess(c, "public", ...draftPhotos);
  assert.equal(c.archive(shop, live.id, true, live.revision), undefined);
  expectAccess(c, "owner", ...activePhotos);
  expectAccess(c, "public", ...draftPhotos, logoPhoto);
  assert.equal(c.deleteArchived(shop, live.id), undefined);
  expectAccess(c, "none", ...activePhotos);

  assert.equal(c.publish(shop, false), undefined);
  expectAccess(c, "owner", ...draftPhotos, coverPhoto, logoPhoto);
});

test("replacement invalidates every old photo ID immediately and on catalog reopen", t => {
  const { c, db } = fixture(t);
  assert.equal(c.save(shop, product(), main, [gallery]), undefined);
  assert.equal(c.saveAppearance(shop, background, { cover, logo }), undefined);
  assert.equal(c.publish(shop, true), undefined);
  const [item] = c.editorItems(shop);
  const appearance = c.appearance(shop);
  const oldPhotos: Photo[] = [
    [photoId(item.image), main], [photoId(item.gallery?.[0]), gallery],
    [photoId(appearance.cover), cover], [photoId(appearance.logo), logo],
  ];
  expectAccess(c, "public", ...oldPhotos);

  const update = product({ id: item.id, revision: item.revision!, replaceGallery: item.gallery![0] });
  const replacement = new Uint8Array([5, 6]);
  assert.equal(c.save(shop, update, replacement, [replacement]), undefined);
  assert.equal(c.saveAppearance(shop, background, { cover: replacement, logo: replacement }), undefined);
  expectAccess(c, "none", ...oldPhotos);

  const reopened = catalog(db);
  const [replaced] = reopened.editorItems(shop);
  const updatedAppearance = reopened.appearance(shop);
  expectAccess(reopened, "none", ...oldPhotos);
  expectAccess(reopened, "public",
    [photoId(replaced.image), replacement], [photoId(replaced.gallery?.[0]), replacement],
    [photoId(updatedAppearance.cover), replacement], [photoId(updatedAppearance.logo), replacement]);

  assert.equal(reopened.saveAppearance(shop, background, { cover: null, logo: null }), undefined);
  expectAccess(reopened, "none", [photoId(updatedAppearance.cover), replacement], [photoId(updatedAppearance.logo), replacement]);
});

test("legacy IDs keep the first accessible source when the same ID occurs in two tables", t => {
  const { c, db } = fixture(t);
  const legacy = "legacy-photo.2019";
  const insert = db.prepare("INSERT INTO listings(id,owner,item,photoId,photo) VALUES(?,?,?,?,?)");
  insert.run("legacy", shop, JSON.stringify({ id: "legacy", category: "Блокноты", image: `/api/catalog/${legacy}` }), legacy, main);
  insert.run("another", shop, JSON.stringify({ id: "another", category: "Блокноты" }), "another-photo", main);
  db.prepare("INSERT INTO listing_images(listingId,photoId,photo) VALUES(?,?,?)").run("another", legacy, gallery);
  assert.equal(c.publish(shop, true), undefined);
  const reopened = catalog(db);
  expectAccess(reopened, "public", [legacy, main]);

  assert.equal(reopened.archive(shop, "legacy", true), undefined);
  for (const [viewer, bytes] of [[undefined, gallery], [shop, main], [other, gallery]] as const) {
    assert.equal(reopened.canViewPhoto(legacy, viewer), true);
    assert.deepEqual(reopened.photo(legacy, viewer), bytes);
  }
  assert.equal(reopened.deleteArchived(shop, "legacy"), undefined);
  expectAccess(reopened, "public", [legacy, gallery]);
});
