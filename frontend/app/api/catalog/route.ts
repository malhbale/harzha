import { revalidatePath } from "next/cache";
import { currentShop, staleCategory, staleFeatured, staleProduct, stalePublication, staleShop, store } from "@/entities/seller";
import { readPresentationPatch, type StorePresentation } from "@/shared/model/appearance";
import { readCategoryMove } from "@/shared/model/category-move";
import { readCatalogForm, readGallery, readImage } from "./upload";

const fail = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(request: Request) {
  // Next.js can normalize 127.0.0.1 to localhost in request.url.
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const expectedOrigin = process.env.NODE_ENV === "development" && host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
    ? url.protocol + "//" + host
    : process.env.PUBLIC_ORIGIN ?? url.origin;
  if (request.headers.get("origin") !== expectedOrigin || request.headers.get("x-harzha") !== "catalog") return fail("Запрос отклонён.", 403);
  const owner = await currentShop();
  if (!owner) return fail("Сессия истекла. Войдите снова.", 401);
  const form = await readCatalogForm(request);
  if (typeof form === "string") return fail(form);
  if (form.getAll("action").length !== 1) return fail("Укажите одно действие.");
  // An old dashboard may still be open after signing into another shop.
  // Never take the owner from the form, even when the names match.
  if (form.has("expectedOwner") && form.get("expectedOwner") !== owner) {
    return fail("Открыт другой магазин. Обновите страницу и проверьте профиль.", 409);
  }
  const catalog = store().catalog;
  const flag = form.get("on");
  const on = flag === "true";
  const action = form.get("action");
  const token = form.get("revision");
  const revision = typeof token === "string" && form.getAll("revision").length === 1 ? token : "";
  const categoryToken = form.get("categoryRevision");
  const categoryRevision = typeof categoryToken === "string" && form.getAll("categoryRevision").length === 1 ? categoryToken : "";
  if ((action === "publish" || action === "archive") &&
      (form.getAll("on").length !== 1 || (flag !== "true" && flag !== "false"))) {
    return fail("Укажите видимость.");
  }
  let error;
  switch (action) {
    case "publish": error = catalog.publish(owner, on, revision); break;
    case "archive":
    case "delete":
    case "draft":
    case "stock":
    case "duplicate": {
      const id = form.get("id");
      if (typeof id !== "string" || !id) return fail("Укажите товар.");
      // Legacy clients did not send revisions with these actions.
      const expected = form.has("revision") || form.has("expectedOwner") ? revision : undefined;
      if ((action === "draft" || action === "stock") &&
          (form.getAll("on").length !== 1 || (flag !== "true" && flag !== "false"))) return fail("Укажите статус товара.");
      switch (action) {
        case "archive": error = catalog.archive(owner, id, on, expected); break;
        case "delete": error = catalog.deleteArchived(owner, id, expected); break;
        case "draft": error = catalog.setDraft(owner, id, on, expected); break;
        case "stock": error = catalog.setStock(owner, id, on, expected); break;
        case "duplicate": error = catalog.duplicate(owner, id, expected); break;
      }
      break;
    }
    case "appearance": {
      const accent = form.get("accent");
      const background = form.get("background");
      const headline = form.get("headline");
      if (["background", "accent", "headline", "presentation", "cover", "logo", "removeCover", "removeLogo"]
        .some(field => form.getAll(field).length > 1)) return fail("Параметры оформления не должны повторяться.");
      if (typeof background !== "string" || (accent !== null && typeof accent !== "string") ||
          (headline !== null && typeof headline !== "string")) return fail("Проверьте цвета и заголовок витрины.");
      if (["removeCover", "removeLogo"].some(field => form.has(field) && form.get(field) !== "true" && form.get(field) !== "false") ||
          (form.has("cover") && form.get("removeCover") === "true") ||
          (form.has("logo") && form.get("removeLogo") === "true")) return fail("Выберите одно действие для каждого изображения.");
      let patch: Partial<StorePresentation> | undefined;
      const raw = form.get("presentation");
      if (raw !== null) {
        const invalid = "Проверьте оформление каталога и обложки.";
        if (typeof raw !== "string") return fail(invalid);
        patch = readPresentationPatch(raw);
        if (!patch) return fail(invalid);
      }
      const cover = await readImage(form, "cover");
      if (typeof cover === "string") return fail(cover);
      const logo = await readImage(form, "logo");
      if (typeof logo === "string") return fail(logo);
      error = catalog.saveAppearance(owner, background, {
        cover: cover ?? (form.get("removeCover") === "true" ? null : undefined),
        logo: logo ?? (form.get("removeLogo") === "true" ? null : undefined),
      }, headline ?? undefined, accent ?? undefined, revision, patch);
      break;
    }
    case "save": {
      const mode = form.get("categoryMode");
      if (mode === null) return fail("Обновите страницу и заново выберите категорию товара.", 409);
      if (form.getAll("categoryMode").length !== 1 || (mode !== "existing" && mode !== "create") ||
          form.getAll("category").length !== 1 || typeof form.get("category") !== "string" ||
          (mode === "existing" ? !categoryRevision : form.has("categoryRevision"))) {
        return fail("Выберите категорию из списка или создайте новую.");
      }
      const photo = await readImage(form, "photo");
      if (typeof photo === "string") return fail(photo);
      const gallery = await readGallery(form);
      if (typeof gallery === "string") return fail(gallery);
      error = catalog.save(owner, form, photo, gallery);
      break;
    }
    case "moveCategory": {
      if (form.getAll("expectedOwner").length !== 1) return fail("Проверьте профиль магазина.", 409);
      const raw = form.get("move");
      const message = "Проверьте выбор товаров и категорию назначения.";
      if (typeof raw !== "string" || form.getAll("move").length !== 1 ||
          Array.from(form.keys()).some(key => !["move", "expectedOwner", "action"].includes(key))) return fail(message);
      const selection = readCategoryMove(raw);
      if (!selection) return fail(message);
      const { status, ...body } = catalog.moveCategory(owner, selection);
      if (status === 200) {
        revalidatePath("/dashboard");
        revalidatePath("/" + owner);
      }
      return Response.json(body, { status });
    }
    case "categoryOrder": {
      if (form.getAll("expectedOwner").length !== 1) return fail("Проверьте профиль магазина.", 409);
      const raw = form.get("categoryOrderIds");
      const message = "Проверьте порядок категорий.";
      if (!revision || typeof raw !== "string" || form.getAll("categoryOrderIds").length !== 1) return fail(message);
      let ids: unknown;
      try { ids = JSON.parse(raw); } catch { return fail(message); }
      if (!Array.isArray(ids) || ids.some(id => typeof id !== "string" || !id)) return fail(message);
      const result = catalog.saveCategoryOrder(owner, ids, revision);
      if (result && "catalog" in result) {
        return Response.json({ error: result.error, catalog: result.catalog }, { status: result.status });
      }
      if (result) return fail(result.error, result.status);
      break;
    }
    case "category": {
      const previous = form.get("previous") ?? "";
      const name = form.get("name");
      if (typeof previous !== "string" || typeof name !== "string" ||
          form.getAll("previous").length > 1 || form.getAll("name").length !== 1) return fail("Проверьте название категории.");
      // Legacy names can include surrounding spaces. Only an empty key creates a category.
      const result = catalog.saveCategory(owner, previous, name, previous === "" ? undefined : categoryRevision);
      if (result && "catalog" in result) {
        return Response.json({ error: result.error, catalog: result.catalog }, { status: result.status });
      }
      if (result) return fail(result.error, result.status);
      break;
    }
    case "settings": {
      const description = form.get("description") ?? "";
      const deliveryInfo = form.get("deliveryInfo") ?? "";
      const whatsappPhone = form.get("whatsappPhone") ?? "";
      const telegramUsername = form.get("telegramUsername") ?? "";
      if (typeof description !== "string" || typeof deliveryInfo !== "string" ||
          typeof whatsappPhone !== "string" || typeof telegramUsername !== "string") {
        return fail("Проверьте настройки магазина.");
      }
      error = catalog.saveSettings(owner, { description, deliveryInfo, whatsappPhone, telegramUsername }, revision);
      break;
    }
    default: return fail("Неизвестное действие.");
  }
  if (error === staleCategory || error === staleFeatured || error === staleShop || error === stalePublication) {
    return Response.json({
      error: revision || error === staleCategory ? error : "Обновите страницу, чтобы проверить последнюю версию магазина.",
      catalog: catalog.editorSnapshot(owner),
    }, { status: 409 });
  }
  if (error) return fail(error, error === staleProduct ? 409 : 400);
  revalidatePath("/dashboard");
  revalidatePath("/" + owner);
  return Response.json(catalog.editorSnapshot(owner));
}
