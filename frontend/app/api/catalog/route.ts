import { revalidatePath } from "next/cache";
import { currentShop, staleProduct, store } from "@/entities/seller";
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
  const catalog = store().catalog;
  const flag = form.get("on");
  const on = flag === "true";
  const action = form.get("action");
  let error;
  switch (action) {
    case "publish": error = catalog.publish(owner, on); break;
    case "archive": error = catalog.archive(owner, String(form.get("id")), on); break;
    case "delete": error = catalog.deleteArchived(owner, String(form.get("id"))); break;
    case "draft":
    case "stock":
    case "duplicate": {
      const id = form.get("id");
      if (typeof id !== "string" || !id) return fail("Укажите товар.");
      if (action !== "duplicate" && flag !== "true" && flag !== "false") return fail("Укажите статус товара.");
      error = action === "draft" ? catalog.setDraft(owner, id, on)
        : action === "stock" ? catalog.setStock(owner, id, on)
          : catalog.duplicate(owner, id);
      break;
    }
    case "appearance": {
      const accent = form.get("accent");
      if (accent !== null && typeof accent !== "string") return fail("Выберите акцент витрины.");
      const cover = await readImage(form, "cover");
      if (typeof cover === "string") return fail(cover);
      const logo = await readImage(form, "logo");
      if (typeof logo === "string") return fail(logo);
      error = catalog.saveAppearance(owner, String(form.get("background")), {
        cover: cover ?? (form.get("removeCover") === "true" ? null : undefined),
        logo: logo ?? (form.get("removeLogo") === "true" ? null : undefined),
      }, form.has("headline") ? String(form.get("headline")) : undefined, accent ?? undefined);
      break;
    }
    case "save": {
      const photo = await readImage(form, "photo");
      if (typeof photo === "string") return fail(photo);
      const gallery = await readGallery(form);
      if (typeof gallery === "string") return fail(gallery);
      error = catalog.save(owner, form, photo, gallery);
      break;
    }
    case "category": {
      const previous = form.get("previous") ?? "";
      const name = form.get("name");
      if (typeof previous !== "string" || typeof name !== "string") return fail("Проверьте название категории.");
      const result = catalog.saveCategory(owner, previous, name);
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
      error = catalog.saveSettings(owner, { description, deliveryInfo, whatsappPhone, telegramUsername });
      break;
    }
    default: return fail("Неизвестное действие.");
  }
  if (error) return fail(error, error === staleProduct ? 409 : 400);
  revalidatePath("/dashboard");
  revalidatePath("/" + owner);
  return Response.json({
    items: catalog.editorItems(owner),
    published: catalog.published(owner),
    appearance: catalog.appearance(owner),
    categories: catalog.categories(owner),
    settings: catalog.settings(owner),
  });
}
