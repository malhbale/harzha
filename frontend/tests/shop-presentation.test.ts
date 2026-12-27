import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { catalog, staleFeatured, stalePublication, staleShop } from "../src/entities/seller/catalog.ts";
import { openStore } from "../src/entities/seller/store.ts";
import { defaultPresentation, type StorePresentation } from "../src/shared/model/appearance.ts";

const shop = "studio";
const other = "shelf";
const background = "#c2bbad";
const cover = new Uint8Array([5, 6]);
const logo = new Uint8Array([7, 8]);
const photoId = (url: string) => url.split("/").at(-1)!;

function fixture(t: TestContext) {
  const db = openStore(":memory:");
  t.after(() => db.close());
  assert.ok(db.ensureOwner(shop, "41140000-0000-4000-8000-000000000001"));
  assert.ok(db.ensureOwner(other, "41140000-0000-4000-8000-000000000002"));
  return db.catalog;
}

function product(title: string, draft = false) {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    title, category: "Сумки", price: "1500,50", productMode: "simple", attributes: "[]", stock: "0", draft: String(draft),
  })) form.set(field, value);
  return form;
}

function add(c: ReturnType<typeof catalog>, owner: string, title: string, draft = false) {
  assert.equal(c.save(owner, product(title, draft), logo), undefined);
  return c.editorItems(owner)[0];
}

test("appearance migration preserves old data and old writes and can run again", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL);
    INSERT INTO sellers VALUES ('studio','',X''), ('shelf','',X'');
    CREATE TABLE shop_appearance(
      owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE,
      background TEXT NOT NULL, headline TEXT, accent TEXT
    );
    CREATE TABLE shop_images(
      owner TEXT NOT NULL REFERENCES shop_appearance(owner) ON DELETE CASCADE,
      slot TEXT NOT NULL, photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL, PRIMARY KEY(owner,slot)
    );
    INSERT INTO shop_appearance VALUES ('studio','#c2bbad','Старая обложка','olive');
    INSERT INTO shop_images VALUES ('studio','cover','old-cover',X'0506'), ('studio','logo','old-logo',X'0708');
  `);
  const c = catalog(db);
  const legacy = { background, headline: "Старая обложка", accent: "olive", cover: "/api/catalog/old-cover", logo: "/api/catalog/old-logo" };
  assert.deepEqual(c.appearance(shop), legacy);
  assert.deepEqual(c.photo("old-cover", shop), cover);
  assert.deepEqual(c.photo("old-logo", shop), logo);
  assert.equal(c.photo("old-cover", other), undefined);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  db.exec("INSERT INTO shop_appearance(owner,background) VALUES ('shelf','#ffffff')");
  assert.deepEqual(c.appearance(other), { background: "#ffffff" });
  assert.deepEqual(catalog(db).appearance(shop), legacy);
  const before = c.editorSnapshot(shop);
  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, before.revisions.appearance, { layout: "list" }), undefined);
  const after = c.editorSnapshot(shop);
  assert.deepEqual(after.appearance, { ...legacy, presentation: { ...defaultPresentation, layout: "list" } });
  assert.deepEqual(catalog(db).editorSnapshot(shop), after);
  assert.deepEqual(c.appearance(other), { background: "#ffffff" });
});

test("partial presentation updates and clearing are versioned, including reversions", t => {
  const c = fixture(t);
  const item = add(c, shop, "Льняная сумка");
  const empty = c.editorSnapshot(shop);
  assert.equal(c.saveAppearance(shop, empty.appearance.background, {}, undefined, undefined, empty.revisions.appearance, {}), undefined);
  assert.deepEqual(c.editorSnapshot(shop), empty);
  assert.equal(c.saveAppearance(shop, background, { cover, logo }, "В мастерской", "olive", empty.revisions.appearance, {
    layout: "list", ratio: "square", fit: "cover", corners: "straight", coverMode: "banner", coverFocus: "top",
    announcement: " В наличии ", featured: [item.id],
  }), undefined);
  const a = c.editorSnapshot(shop);
  assert.deepEqual(a.appearance.presentation, {
    layout: "list", ratio: "square", fit: "cover", corners: "straight", coverMode: "banner", coverFocus: "top",
    announcement: "В наличии", featured: [item.id],
  });
  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, a.revisions.appearance, { ratio: "portrait" }), undefined);
  const b = c.editorSnapshot(shop);
  assert.deepEqual(b.appearance.presentation, { ...a.appearance.presentation, ratio: "portrait" });
  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, b.revisions.appearance, { ratio: "square" }), undefined);
  const restored = c.editorSnapshot(shop);
  assert.deepEqual(restored.appearance, a.appearance);
  assert.equal(new Set([a.revisions.appearance, b.revisions.appearance, restored.revisions.appearance]).size, 3);
  assert.equal(new Set([a.revisions.publish, b.revisions.publish, restored.revisions.publish]).size, 3);
  assert.equal(c.publish(shop, true, a.revisions.publish), stalePublication);
  assert.equal(c.saveAppearance(shop, "#eeeeee", { cover: null }, undefined, undefined, a.revisions.appearance, { announcement: "" }), staleShop);
  assert.deepEqual(c.editorSnapshot(shop), restored);
  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, restored.revisions.appearance, {
    announcement: "", featured: [],
  }), undefined);
  assert.deepEqual(c.appearance(shop), {
    ...a.appearance, presentation: { ...a.appearance.presentation, announcement: "", featured: [] },
  });
});

test("hidden covers and titles are private even from a published shop or a known photo URL", t => {
  const c = fixture(t);
  const live = add(c, shop, "Льняная сумка");
  const draft = add(c, shop, "Черновик", true);
  const info = { description: "Мастерская", deliveryInfo: "Самовывоз", whatsappPhone: "", telegramUsername: "" };
  assert.equal(c.saveSettings(shop, info), undefined);
  assert.equal(c.saveAppearance(shop, background, { cover, logo }, "Скрытый заголовок", "olive", undefined, {
    coverMode: "hidden", featured: [live.id],
  }), undefined);
  const editor = c.editorSnapshot(shop);
  const coverId = photoId(editor.appearance.cover!);
  const logoId = photoId(editor.appearance.logo!);
  assert.equal(editor.appearance.headline, "Скрытый заголовок");
  assert.equal(c.storefrontSnapshot(shop, false), undefined);
  assert.equal(c.storefrontSnapshot(shop, true)?.published, false);
  assert.equal(c.publish(shop, true, editor.revisions.publish), undefined);
  const publicView = c.storefrontSnapshot(shop, false)!;
  assert.deepEqual(publicView, c.storefrontSnapshot(shop, true));
  assert.equal(publicView.published, true);
  assert.deepEqual(publicView.products.map(item => item.id), [live.id]);
  assert.deepEqual(publicView.settings, info);
  assert.deepEqual(publicView.appearance.presentation?.featured, [live.id]);
  assert.equal(Object.hasOwn(publicView.appearance, "cover"), false);
  assert.equal(Object.hasOwn(publicView.appearance, "headline"), false);
  assert.equal(publicView.appearance.logo, editor.appearance.logo);
  assert.equal(c.photo(coverId), undefined);
  assert.equal(c.photo(coverId, other), undefined);
  assert.equal(c.photo(photoId(draft.image!), other), undefined);
  assert.deepEqual(c.photo(coverId, shop), cover);
  assert.deepEqual(c.photo(logoId, other), logo);
  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, editor.revisions.appearance, { coverMode: "banner" }), undefined);
  assert.deepEqual(c.photo(coverId), cover);
  assert.equal(c.storefrontSnapshot(shop, false)?.appearance.headline, "Скрытый заголовок");
});

test("pins validate store and visibility and are removed by saving as a draft, quick draft, and archive", t => {
  const c = fixture(t);
  add(c, shop, "Основа витрины");
  const draft = add(c, shop, "Черновик", true);
  const saved = add(c, shop, "Правка");
  const quick = add(c, shop, "Быстрое действие");
  const archive = add(c, shop, "Архив");
  const foreign = add(c, other, "Чужая сумка");
  assert.equal(c.saveAppearance(other, background, { logo }, undefined, undefined, undefined, { featured: [foreign.id] }), undefined);
  const otherSnapshot = c.editorSnapshot(other);
  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, undefined, { featured: [archive.id, quick.id, saved.id] }), undefined);
  const before = c.editorSnapshot(shop);
  for (const id of [draft.id, foreign.id, "deleted"]) {
    assert.equal(c.saveAppearance(shop, "#ffffff", { cover }, undefined, undefined, before.revisions.appearance, { featured: [id] }), staleFeatured);
  }
  for (const patch of [{ layout: "cards" } as unknown as Partial<StorePresentation>, { featured: new Array<string>(1) }]) {
    assert.match(c.saveAppearance(shop, background, {}, undefined, undefined, before.revisions.appearance, patch) ?? "", /оформления/);
  }
  assert.deepEqual(c.editorSnapshot(shop), before);

  const edit = product(saved.title, true);
  edit.set("id", saved.id);
  edit.set("revision", saved.revision!);
  assert.equal(c.save(shop, edit), undefined);
  const afterSave = c.editorSnapshot(shop);
  assert.deepEqual(afterSave.appearance.presentation?.featured, [archive.id, quick.id]);
  assert.notEqual(afterSave.revisions.appearance, before.revisions.appearance);
  assert.equal(c.setDraft(shop, quick.id, true, quick.revision), undefined);
  assert.deepEqual(c.appearance(shop).presentation?.featured, [archive.id]);
  assert.equal(c.archive(shop, archive.id, true, archive.revision), undefined);
  assert.deepEqual(c.appearance(shop).presentation?.featured, []);
  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, before.revisions.appearance, { featured: [archive.id] }), staleFeatured);
  assert.equal(c.setDraft(shop, saved.id, false), undefined);
  assert.equal(c.setDraft(shop, quick.id, false), undefined);
  assert.equal(c.archive(shop, archive.id, false), undefined);
  assert.deepEqual(c.appearance(shop).presentation?.featured, []);
  assert.deepEqual(c.editorSnapshot(other), otherSnapshot);
});

test("the public snapshot filters a legacy stale pin and permanent deletion removes it from storage", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE sellers(name TEXT PRIMARY KEY); INSERT INTO sellers VALUES ('studio'), ('shelf')");
  const c = catalog(db);
  const live = add(c, shop, "Живая карточка");
  const item = add(c, shop, "Устаревшее закрепление");
  assert.equal(c.saveAppearance(shop, background, {}, undefined, undefined, undefined, { featured: [item.id, live.id] }), undefined);
  assert.equal(c.publish(shop, true), undefined);
  // An older writer can still archive a product without updating presentation.
  db.prepare("UPDATE listings SET archived=1 WHERE id=?").run(item.id);
  assert.deepEqual(c.storefrontSnapshot(shop, false)?.appearance.presentation?.featured, [live.id]);
  const before = c.editorSnapshot(shop);
  assert.ok(c.deleteArchived(other, item.id));
  assert.deepEqual(c.editorSnapshot(shop), before);
  assert.equal(c.deleteArchived(shop, item.id, before.items[0].revision), undefined);
  const after = c.editorSnapshot(shop);
  assert.deepEqual(after.appearance.presentation?.featured, [live.id]);
  assert.notEqual(after.revisions.appearance, before.revisions.appearance);
});
