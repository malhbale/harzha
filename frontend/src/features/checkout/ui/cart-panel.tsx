"use client";

import { useEffect, useRef } from "react";
import { MAX_QUANTITY, type CartItem } from "@/entities/cart";
import { ProductPhoto, type Product } from "@/entities/product";
import type { Shop } from "@/entities/shop";
import { formatRubles } from "@/shared/lib/money";
import { Icon } from "@/shared/ui/icon";
import { usePrepareOrder } from "../model/use-prepare-order";
import { OrderDraft } from "./order-draft";
import styles from "./cart-panel.module.css";

interface Props {
  items: CartItem[];
  products: Product[];
  shop: Shop;
  onChange: (variantId: string, quantity: number) => void;
  demo?: boolean;
}

export function CartPanel({ items, products, shop, onChange, demo = false }: Props) {
  const { catalog, draft, unavailable, canPrepare, prepare, invalidate, needsConfirmation, pending, error, order } =
    usePrepareOrder(items, products, shop.slug, demo);
  const list = useRef<HTMLUListElement>(null);
  const empty = useRef<HTMLParagraphElement>(null);
  const focusAfterRemoval = useRef<number | null>(null);

  useEffect(() => {
    if (focusAfterRemoval.current === null) return;
    const row = list.current?.children[Math.min(focusAfterRemoval.current, items.length - 1)];
    (row?.querySelector<HTMLButtonElement>("[data-remove]") ?? empty.current)?.focus();
    focusAfterRemoval.current = null;
  }, [items]);

  function changeQuantity(variantId: string, quantity: number, index: number) {
    if (quantity === 0) focusAfterRemoval.current = index;
    invalidate();
    onChange(variantId, quantity);
  }

  if (!items.length) return (
    <div className={styles.empty}>
      <Icon name="bag" size={28} />
      <p ref={empty} tabIndex={-1}>Корзина пока пуста.</p>
    </div>
  );

  const lines = new Map(draft.lines.map((line) => [line.variantId, line]));
  const total = draft.lines.reduce((sum, line) => unavailable.has(line.variantId) ? sum : sum + line.subtotalKopecks, 0);

  return (
    <div className={styles.cart}>
      <ul className={styles.items} ref={list} aria-label="Товары в корзине">
        {items.map(({ variantId, quantity }, index) => {
          const line = lines.get(variantId);
          const blocked = unavailable.has(variantId);
          const product = line?.product ?? catalog.find((item) => item.variants.some((variant) => variant.id === variantId));
          const variant = product?.variants.find((item) => item.id === variantId);
          const title = line?.title ?? product?.title ?? "Товар из корзины";

          return (
            <li className={styles.line} key={variantId}>
              {product?.image ? <ProductPhoto product={product} className={styles.photo} decorative /> : (
                <span className={styles.placeholder}><Icon name="bag" /></span>
              )}
              <div className={styles.details}>
                <h3>{title}</h3>
                {variant && <p className={styles.variant}>{variant.color} / {variant.size}</p>}
                {blocked ? <p className={styles.unavailable}>Вариант недоступен</p> : line && (
                  <p className={styles.price}>
                    <strong>{formatRubles(line.subtotalKopecks)}</strong>
                    {quantity > 1 && <span>{formatRubles(line.priceKopecks)} за шт.</span>}
                  </p>
                )}
              </div>
              <div className={styles.actions}>
                {!blocked && (
                  <div className={styles.quantity} role="group" aria-label={`Количество: ${title}, ${variant?.color}, ${variant?.size}`}>
                    <button className="icon-button" type="button" aria-label="Уменьшить количество"
                      onClick={() => changeQuantity(variantId, quantity - 1, index)}>
                      <span aria-hidden="true">−</span>
                    </button>
                    <output aria-label="Количество товара">{quantity}</output>
                    <button className="icon-button" type="button" aria-label="Увеличить количество"
                      disabled={quantity >= MAX_QUANTITY} onClick={() => changeQuantity(variantId, quantity + 1, index)}>
                      <Icon name="plus" size={17} />
                    </button>
                  </div>
                )}
                <button className={blocked ? "secondary-button" : "icon-button"} type="button" data-remove
                  aria-label={`Удалить ${title}`} onClick={() => changeQuantity(variantId, 0, index)}>
                  <Icon name="trash" size={18} />
                  {blocked && "Удалить"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className={styles.summary}>
        <p className={styles.total}>
          <span>{unavailable.size ? "Итого по доступным товарам" : "Итого"}</span>
          <strong>{formatRubles(total)}</strong>
        </p>
        {needsConfirmation && !unavailable.size && (
          <p className={styles.review} role="status">Данные заказа изменились. Проверьте позиции и сумму.</p>
        )}
        {error ? <p className={styles.error} role="alert">{error}</p> : unavailable.size > 0 && (
          <p className={styles.error} role="status">Удалите недоступные позиции, чтобы подготовить заказ.</p>
        )}
        {!order && (
          <button type="button" className={`primary-button ${styles.prepare}`} aria-busy={pending}
            aria-disabled={pending || !canPrepare} onClick={prepare}>
            {pending ? "Проверяем корзину…" : needsConfirmation ? "Подтвердить изменения" : "Подготовить заказ"}
            {!pending && <Icon name="right" size={18} />}
          </button>
        )}
      </div>

      {order && <OrderDraft order={order} demo={demo} />}
    </div>
  );
}
