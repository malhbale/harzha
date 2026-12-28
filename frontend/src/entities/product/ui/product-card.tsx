"use client";

import { useCallback, useId, useLayoutEffect, useRef } from "react";
import { Icon } from "@/shared/ui/icon";
import type { StorePresentation } from "@/shared/model/appearance";
import { productPriceLabel, variantLabel } from "@/shared/model/product";
import { ProductPhoto } from "./product-photo";
import type { Product, ProductVariant } from "../model/types";
import s from "./product-card.module.css";

interface Props {
  product: Product;
  matched?: ProductVariant;
  saved: boolean;
  onSave: () => void;
  onOpen: () => void;
  onQuickAdd?: () => void;
  cartReady?: boolean;
  single?: boolean;
  prioritizePhoto?: boolean;
  quantity?: number;
  onQuantity?: (delta: 1 | -1) => void;
  maximum?: number;
  fullCart?: { limit: number; open: () => void };
  presentation?: StorePresentation;
}

// Fallback for browsers without sizes="auto".
// Match the shop gutters, tablet rail and column gaps in the storefront grid.
const mobileWidth = "100vw - 2 * clamp(14px, 4.1vw, 16px)";
const gridPhotoSizes = [
  "(width < 19.5rem) calc(100vw - 28px)",
  `(width < 40rem) calc((${mobileWidth} - 14px) / 2)`,
  "(width < 64rem) calc((100vw - max(96px, 6rem) - 84px) / 3)",
  "calc((min(100vw, 1216px) - 136px) / 4)",
].join(", ");
const listPhotoSizes = `(width < 40rem) clamp(60px, calc((${mobileWidth}) * 0.34), 10rem), 10rem`;

export function ProductCard({
  product, matched, saved, onSave, onOpen, onQuickAdd, cartReady, single, prioritizePhoto, quantity = 0, onQuantity, maximum, fullCart, presentation,
}: Props) {
  const available = product.variants.some(item => item.inStock);
  const choices = matched && variantLabel(product, matched, " · ");
  const simple = product.options?.length === 0 && product.variants.length === 1;
  const canQuickAdd = simple && Boolean(onQuickAdd);
  const showQuantity = available && simple && quantity > 0 && onQuantity !== undefined;
  const atMaximum = maximum !== undefined && quantity >= maximum;
  const hasChoices = product.options ? product.options.length > 0 : product.variants.length > 1;
  const actionLabel = hasChoices ? "Выбрать вариант" : "Открыть товар";
  const list = presentation?.layout === "list";
  const sizesHint = list ? "(max-width: 470px) 34vw, 160px"
    : single ? "(max-width: 420px) 92vw, 384px"
      : "(max-width: 311px) 92vw, (max-width: 639px) 46vw, (max-width: 959px) 31vw, 300px";
  const photoSizes = list ? listPhotoSizes : single ? `min(24rem, calc(${mobileWidth}))` : gridPhotoSizes;
  const limitId = useId();
  const cartLimitId = useId();
  const cartIsFull = Boolean(fullCart);
  const purchase = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const trackFocus = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    // Ref cleanup runs while the outgoing control can still hold focus.
    return () => {
      if (document.activeElement === button) restoreFocus.current = true;
    };
  }, []);
  useLayoutEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    if (document.activeElement !== document.body) return;
    purchase.current?.querySelector<HTMLButtonElement>("[data-purchase-focus]")?.focus({ preventScroll: true });
  }, [showQuantity, canQuickAdd, available, cartIsFull]);

  function quickAdd() {
    if (!fullCart) {
      onQuickAdd?.();
      return;
    }
    const target = purchase.current?.querySelector<HTMLButtonElement>("[data-open-cart]");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }

  return <article className={s.product} data-layout={presentation?.layout} data-ratio={presentation?.ratio}
    data-fit={presentation?.fit} data-corners={presentation?.corners}>
    <ProductPhoto product={product} decorative
      className={!presentation && product.image?.startsWith("/demo/") ? `${s.picture} ${s.showcase}` : s.picture}
      sizes={sizesHint} catalogSizes={photoSizes} maxWidth={list ? 640 : 960}
      fetchPriority={prioritizePhoto ? "high" : undefined} />
    <div className={s.details}>
      <div className={s.summary}>
        <h3><button type="button" className={s.open} aria-label={`Подробнее: ${product.title}`} onClick={onOpen}>{product.title}</button></h3>
        <button type="button" className={s.save} aria-label={`В избранное: ${product.title}`}
          aria-pressed={saved} onClick={onSave}><Icon name="heart" size={20} filled={saved} /></button>
        {choices && <p className={s.variants}>{choices}</p>}
        <strong className={s.price}>{productPriceLabel(product, matched ? [matched] : undefined)}</strong>
      </div>
      <div className={s.purchase} ref={purchase}>
        {!available ? <span className={s.unavailable}>Нет в наличии</span> : showQuantity
          ? <div className={s.quantity} role="group" aria-label={`Количество: ${product.title}`}>
            <button type="button" className={s.step} ref={trackFocus} disabled={!cartReady}
              aria-label={`Уменьшить количество: ${product.title}`} onClick={() => onQuantity(-1)}>
              <span className={s.minus} aria-hidden="true" />
            </button>
            <span className={s.readout} aria-live="polite" aria-atomic="true">{quantity} шт.
              {atMaximum && <small id={limitId}>Лимит<span className="sr-only"> для товара в корзине</span></small>}
            </span>
            <button type="button" className={s.step} ref={trackFocus} data-purchase-focus disabled={!cartReady}
              aria-label={`Увеличить количество: ${product.title}`} aria-disabled={atMaximum || undefined}
              aria-describedby={atMaximum ? limitId : undefined} onClick={() => { if (!atMaximum) onQuantity(1); }}>
              <Icon name="plus" size={22} />
            </button>
          </div>
          : canQuickAdd ? <>
            <button type="button" className={`primary-button ${s.action}`} ref={trackFocus} data-purchase-focus
              aria-label={`В корзину: ${product.title}`} aria-describedby={fullCart ? cartLimitId : undefined}
              disabled={!cartReady} onClick={quickAdd}>
              <Icon name="bag" size={20} /> В корзину
            </button>
            <p className={s.cartLimit} id={cartLimitId} role="status">
              {fullCart && `В корзине уже ${fullCart.limit} позиций`}
            </p>
            {fullCart && <button type="button" className={`secondary-button ${s.action} ${s.softAction} ${s.openCart}`}
              ref={trackFocus} data-open-cart aria-describedby={cartLimitId} onClick={() => {
                purchase.current?.querySelector<HTMLButtonElement>("[data-purchase-focus]")?.focus({ preventScroll: true });
                fullCart.open();
              }}>
              Открыть корзину
            </button>}
          </>
          : <button type="button" className={`secondary-button ${s.action} ${s.softAction}`}
            aria-label={`${actionLabel}: ${product.title}`} onClick={onOpen}>
            {actionLabel}
          </button>}
      </div>
    </div>
  </article>;
}
