import { useEffect, useRef, useState } from "react";
import type { CartItem } from "@/entities/cart";
import type { Product } from "@/entities/product";
import { prepareDraft } from "./draft";

type Draft = ReturnType<typeof prepareDraft>;

interface Review {
  shop: string;
  source: Product[];
  products: Product[];
  unavailable: string[];
  needsConfirmation: boolean;
}

export interface PreparedOrder {
  draft: Draft;
  links: { whatsapp?: string; telegram?: string; whatsappChat?: string; telegramChat?: string };
}

type Check = { key: string } & (
  { stage: "pending" } | { stage: "ready"; order: PreparedOrder } | { stage: "error"; message: string }
);

const retryMessage = "Не удалось проверить корзину. Попробуйте ещё раз.";
const requestTimeoutMs = 12_000;

function details(draft: Draft) {
  return JSON.stringify([draft.totalKopecks, draft.lines.map((line) => [
    line.variantId, line.product.id, line.title, line.sku, line.selection,
    line.quantity, line.priceKopecks, line.subtotalKopecks,
  ])]);
}

function mergeProducts(current: Product[], updates: Product[]) {
  const updatedIds = new Set(updates.map((product) => product.id));
  return [...new Map(updates.map((product) => [product.id, product])).values(),
    ...current.filter((product) => !updatedIds.has(product.id))];
}

export function usePrepareOrder(
  items: CartItem[], products: Product[], slug: string, demo: boolean, isCurrent: () => boolean,
) {
  const [savedReview, setReview] = useState<Review | null>(null);
  const [savedCheck, setCheck] = useState<Check | null>(null);
  const active = useRef<{ key: string; controller: AbortController } | null>(null);
  const review = !demo && savedReview?.shop === slug && savedReview.source === products ? savedReview : null;
  const catalog = review?.products.length ? mergeProducts(products, review.products) : products;
  const draft = prepareDraft(items, catalog);
  const key = JSON.stringify([slug, demo, items, details(draft), draft.unavailable]);
  const check = savedCheck?.key === key ? savedCheck : null;
  const knownUnavailable = new Set([...draft.unavailable, ...(review?.unavailable ?? [])]);
  const unavailable = new Set(items.map((item) => item.variantId).filter((id) => knownUnavailable.has(id)));
  const canPrepare = draft.canPrepare && unavailable.size === 0;

  useEffect(() => () => {
    if (active.current?.key === key) {
      active.current.controller.abort();
      active.current = null;
    }
  }, [key]);

  function invalidate() {
    active.current?.controller.abort();
    active.current = null;
    setCheck(null);
  }

  async function prepare() {
    if (!canPrepare || active.current || !isCurrent()) return;
    if (demo) {
      setCheck({ key, stage: "ready", order: { draft, links: {} } });
      return;
    }

    const request = { key, controller: new AbortController() };
    active.current = request;
    setCheck({ key, stage: "pending" });
    const timeout = setTimeout(() => request.controller.abort(), requestTimeoutMs);

    try {
      const response = await fetch(`/api/storefront/${encodeURIComponent(slug)}/checkout/prepare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: items.map(({ variantId, quantity }) => ({ variantId, quantity })) }),
        signal: request.controller.signal,
      });
      const result = await response.json() as Partial<PreparedOrder> & { error?: string; unavailable?: string[] };
      if (active.current !== request || !isCurrent()) return;

      if (!response.ok) {
        if (response.status === 409 && Array.isArray(result.unavailable)) {
          setReview({
            shop: slug,
            source: products,
            products: review?.products ?? [],
            unavailable: result.unavailable,
            needsConfirmation: review?.needsConfirmation ?? false,
          });
        }
        setCheck({ key, stage: "error", message: result.error || retryMessage });
        return;
      }

      if (!result.draft?.canPrepare || !result.links) throw new Error(retryMessage);
      const needsConfirmation = details(result.draft) !== details(draft);
      setReview({
        shop: slug,
        source: products,
        products: mergeProducts(review?.products ?? [], result.draft.lines.map((line) => line.product)),
        unavailable: [],
        needsConfirmation,
      });
      setCheck(needsConfirmation ? null : { key, stage: "ready", order: { draft: result.draft, links: result.links } });
    } catch {
      if (active.current === request && isCurrent()) setCheck({ key, stage: "error", message: retryMessage });
    } finally {
      clearTimeout(timeout);
      if (active.current === request) active.current = null;
    }
  }

  return {
    catalog, draft, unavailable, knownUnavailable, canPrepare, prepare, invalidate,
    needsConfirmation: review?.needsConfirmation ?? false,
    pending: check?.stage === "pending",
    error: check?.stage === "error" ? check.message : null,
    order: check?.stage === "ready" ? check.order : null,
  };
}
