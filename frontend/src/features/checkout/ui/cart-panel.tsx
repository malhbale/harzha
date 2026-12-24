"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MAX_QUANTITY, type CartItem } from "@/entities/cart";
import { ProductPhoto, type Product } from "@/entities/product";
import type { Shop } from "@/entities/shop";
import { formatRubles } from "@/shared/lib/money";
import { variantLabel, variantPrice, variantProperties, type ProductAttribute } from "@/shared/model/product";
import { matchesChoiceQuery } from "@/shared/model/product-search";
import { Icon } from "@/shared/ui/icon";
import { usePrepareOrder } from "../model/use-prepare-order";
import { OrderDraft } from "./order-draft";
import styles from "./cart-panel.module.css";

interface Props {
  items: CartItem[];
  products: Product[];
  shop: Shop;
  onChange: (variantId: string, quantity: number) => void;
  onVariant: (oldId: string, newId: string) => void;
  demo?: boolean;
}

interface Choice {
  id: string;
  label: string;
  fields: ProductAttribute[];
  price: string;
  existing: number;
  reason: string;
}

// Several arbitrary option names and values can exceed a mobile select's
// one-line label. Show the complete combination and price before changing it.
function ChangeChoice({ choices, selected, title, apply }: {
  choices: Choice[];
  selected: string;
  title: string;
  apply: (choice: Choice) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const id = useId();
  const action = expanded ? "Свернуть варианты" : "Изменить выбор";
  const matches = expanded ? choices.filter(choice =>
    choice.id !== selected && (!query || matchesChoiceQuery(choice.fields, query))) : [];
  return <div className={styles.changeChoice}>
    <button type="button" className={styles.changeToggle} aria-expanded={expanded} aria-controls={id}
      aria-label={`${action}: ${title}`} data-variant-change onClick={() => {
        setExpanded(!expanded);
        setQuery("");
      }}>
      {action} <Icon name="down" size={16} />
    </button>
    <div id={id} hidden={!expanded}>
      {expanded && <>
        {choices.length > 8 && <input className="control" type="search" aria-label="Поиск по вариантам"
          placeholder="Найти вариант" maxLength={100} value={query} onChange={event => setQuery(event.target.value)} />}
        <div className={styles.alternatives} role="group" aria-label={`Другие варианты: ${title}`}>
          {matches.map(choice => <button key={choice.id} type="button" disabled={!!choice.reason} onClick={() => apply(choice)}>
            <span>{choice.label}</span>
            <b>{choice.price}</b>
            {choice.reason ? <small>{choice.reason}</small> : choice.existing > 0 && <small>Объединить позиции</small>}
          </button>)}
          {!matches.length && <p role="status">Такого варианта нет. Измените запрос.</p>}
        </div>
      </>}
    </div>
  </div>;
}

export function CartPanel({ items, products, shop, onChange, onVariant, demo = false }: Props) {
  const { catalog, draft, unavailable, knownUnavailable, canPrepare, prepare, invalidate, needsConfirmation, pending, error, order } =
    usePrepareOrder(items, products, shop.slug, demo);
  const list = useRef<HTMLUListElement>(null);
  const empty = useRef<HTMLParagraphElement>(null);
  const focusAfterRemoval = useRef<number | null>(null);
  const focusAfterVariant = useRef<string | null>(null);
  const [variantNotice, setVariantNotice] = useState("");

  useEffect(() => {
    if (focusAfterVariant.current !== null) {
      const index = items.findIndex((item) => item.variantId === focusAfterVariant.current);
      list.current?.children[index]?.querySelector<HTMLElement>("[data-variant-change]")?.focus();
      focusAfterVariant.current = null;
    }
    if (focusAfterRemoval.current === null) return;
    const row = list.current?.children[Math.min(focusAfterRemoval.current, items.length - 1)];
    (row?.querySelector<HTMLButtonElement>("[data-remove]") ?? empty.current)?.focus();
    focusAfterRemoval.current = null;
  }, [items]);

  function changeQuantity(variantId: string, quantity: number, index: number) {
    if (quantity === 0) focusAfterRemoval.current = index;
    setVariantNotice("");
    invalidate();
    onChange(variantId, quantity);
  }

  function changeVariant(oldId: string, newId: string, label: string, combinedQuantity: number) {
    focusAfterVariant.current = newId;
    setVariantNotice(combinedQuantity ? `Позиции объединены. ${label}, ${combinedQuantity} шт.` : `Выбран вариант ${label}.`);
    invalidate();
    onVariant(oldId, newId);
  }

  if (!items.length) return (
    <div className={styles.empty}>
      <Icon name="bag" size={28} />
      <p ref={empty} tabIndex={-1}>Корзина пока пуста.</p>
    </div>
  );

  const lines = new Map(draft.lines.map((line) => [line.variantId, line]));
  const quantities = new Map(items.map((item) => [item.variantId, item.quantity]));
  const total = draft.lines.reduce((sum, line) => unavailable.has(line.variantId) ? sum : sum + line.subtotalKopecks, 0);

  return (
    <div className={styles.cart}>
      <p className="sr-only" role="status">{variantNotice}</p>
      <ul className={styles.items} ref={list} aria-label="Товары в корзине">
        {items.map(({ variantId, quantity }, index) => {
          const line = lines.get(variantId);
          const blocked = unavailable.has(variantId);
          const product = line?.product ?? catalog.find((item) => item.variants.some((variant) => variant.id === variantId));
          const variant = product?.variants.find((item) => item.id === variantId);
          const selectedLabel = product && variant && variantLabel(product, variant);
          const title = line?.title ?? product?.title ?? "Товар из корзины";
          const choices = product?.variants.map((option) => {
            const existing = option.id === variantId ? 0 : quantities.get(option.id) ?? 0;
            const reason = !option.inStock || knownUnavailable.has(option.id) ? "нет в наличии"
              : existing + quantity > MAX_QUANTITY ? `в корзине будет больше ${MAX_QUANTITY} шт.` : "";
            const price = formatRubles(variantPrice(product, option));
            return {
              id: option.id, fields: variantProperties(product, option), label: variantLabel(product, option),
              price, existing, reason,
            };
          }) ?? [];
          const apply = (choice: Choice) => {
            if (choice.id === variantId || choice.reason) return;
            changeVariant(variantId, choice.id, choice.label, choice.existing ? choice.existing + quantity : 0);
          };

          return (
            <li className={styles.line} key={variantId}>
              {product?.image ? <ProductPhoto product={product} className={styles.photo} decorative /> : (
                <span className={styles.placeholder}><Icon name="bag" /></span>
              )}
              <div className={styles.details}>
                <h3>{title}</h3>
                {blocked ? <p className={styles.unavailable}>{product?.options?.length === 0 ? "Товар недоступен" : "Вариант недоступен"} · {quantity} шт.</p> : line && (
                  <p className={styles.price}>
                    <strong>{formatRubles(line.subtotalKopecks)}</strong>
                    {quantity > 1 && <span>{formatRubles(line.priceKopecks)} за шт.</span>}
                  </p>
                )}
                {choices.length > 1 && !product?.options ? <label className={styles.variantControl}>
                  Цвет и размер
                  <span className={`control ${styles.variantValue}`}>
                    <span aria-hidden="true">{selectedLabel}</span>
                    <Icon name="down" size={18} />
                    <select className={styles.variantSelect} data-variant-change aria-label={`Цвет и размер: ${title}`}
                      value={variantId} onChange={(event) => {
                        const choice = choices.find((option) => option.id === event.target.value);
                        if (choice) apply(choice);
                      }}>
                      {choices.map(({ id, label, price, existing, reason }) => <option key={id} value={id} disabled={!!reason}>
                        {label} · {price}{reason ? ` · ${reason}` : existing ? " · объединить позиции" : ""}
                      </option>)}
                    </select>
                  </span>
                </label> : selectedLabel && <p className={styles.variant}>{selectedLabel}</p>}
              </div>
              {choices.length > 1 && product?.options && <ChangeChoice
                choices={choices} selected={variantId} title={title} apply={apply} />}
              <div className={styles.actions}>
                {!blocked && (
                  <div className={styles.quantity} role="group" aria-label={`Количество: ${[title, selectedLabel].filter(Boolean).join(", ")}`}>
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
          <p className={styles.error} role="status">Выберите доступный вариант или удалите недоступные позиции, чтобы подготовить заказ.</p>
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
