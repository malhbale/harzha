import { isCheckoutCart } from "@/entities/cart";
import { store } from "@/entities/seller";
import { orderLinks, prepareDraft } from "@/features/checkout";

const respond = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function readCart(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return;
  const reader = request.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return;
      }
      text += decoder.decode(value, { stream: true });
    }
    const body = JSON.parse(text + decoder.decode());
    if (body && Object.keys(body).length === 1 && isCheckoutCart(body.items)) return body.items;
  } catch {
    return;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ shopSlug: string }> }) {
  const { shopSlug } = await params;
  const items = await readCart(request);
  if (!items) return respond({ error: "Проверьте состав корзины и количество товаров." }, 400);
  try {
    // Public visibility applies even when the buyer is signed in as the owner.
    const snapshot = store().catalog.checkoutSnapshot(shopSlug);
    if (!snapshot) return respond({ error: "Витрина сейчас недоступна." }, 404);
    const draft = prepareDraft(items, snapshot.products);
    if (!draft.canPrepare) {
      return respond({ error: "Некоторые варианты больше недоступны.", unavailable: draft.unavailable }, 409);
    }
    return respond({ draft, links: orderLinks(draft.message, snapshot.settings) });
  } catch {
    return respond({ error: "Не удалось проверить корзину. Попробуйте ещё раз." }, 503);
  }
}
