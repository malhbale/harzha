"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MAX_QUANTITY, type CartItem } from "@/entities/cart";
import { ProductPhoto, type Product } from "@/entities/product";
import type { Shop } from "@/entities/shop";
import { formatCompactRubles, formatRubles } from "@/shared/lib/money";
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
  onChange: (variantId: string, delta: QuantityChange) => Promise<boolean>;
  onVariant: (oldId: string, newId: string) => Promise<boolean>;
  isCurrent: () => boolean;
  onPrepare: () => void;
  demo?: boolean;
}

type QuantityChange = 1 | -1 | "remove";
type WriteFocus = { kind: "removal"; id: string; index: number } |
  { kind: "replacement"; id: string; label: string; combinedQuantity: number };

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

export function CartPanel({ items, products, shop, onChange, onVariant, isCurrent, onPrepare, demo = false }: Props) {
  const { catalog, draft, unavailable, knownUnavailable, canPrepare, prepare, invalidate, needsConfirmation, pending, error, order } =
    usePrepareOrder(items, products, shop.slug, demo, isCurrent);
  const list = useRef<HTMLUListElement>(null);
  const empty = useRef<HTMLParagraphElement>(null);
  const focusAfterWrite = useRef<WriteFocus | null>(null);
  const focusAfterEdit = useRef(false);
  const writes = useRef(0);
  const latestWrite = useRef(0);
  const latestApplied = useRef(0);
  const replacing = useRef(new Set<string>());
  const [writing, setWriting] = useState(false);
  const [writeFailed, setWriteFailed] = useState(false);
  const [variantNotice, setVariantNotice] = useState("");

  useEffect(() => {
    if (focusAfterEdit.current && !order) {
      const first = list.current?.querySelector("h3");
      first?.focus({ preventScroll: true });
      first?.scrollIntoView({ block: "start", behavior: "instant" });
      focusAfterEdit.current = false;
    }
    const focus = focusAfterWrite.current;
    if (writes.current || !focus) return;
    focusAfterWrite.current = null;
    const index = items.findIndex(item => item.variantId === focus.id);
    if (focus.kind === "replacement" && index >= 0) {
      const row = list.current?.children[index];
      (row?.querySelector<HTMLElement>("[data-variant-change]") ?? row?.querySelector("h3"))?.focus();
      const quantity = items[index].quantity;
      setVariantNotice(focus.combinedQuantity === quantity
        ? `Позиции объединены. ${focus.label}, ${quantity} шт.`
        : `Выбран вариант ${focus.label}, ${quantity} шт.`);
    } else if (focus.kind === "removal" && index < 0) {
      const row = list.current?.children[Math.min(focus.index, items.length - 1)];
      (row?.querySelector<HTMLButtonElement>("[data-remove]") ?? empty.current)?.focus();
    }
  }, [items, order, writing]);

  async function write(change: () => Promise<boolean>, focus?: WriteFocus) {
    const sequence = ++latestWrite.current;
    writes.current++;
    setWriting(true);
    setWriteFailed(false);
    setVariantNotice("");
    invalidate();
    try {
      const updated = await change();
      if (updated && sequence > latestApplied.current) {
        latestApplied.current = sequence;
        focusAfterWrite.current = focus ?? null;
      }
      if (sequence === latestWrite.current) setWriteFailed(!updated);
    } catch {
      if (sequence === latestWrite.current) setWriteFailed(true);
    } finally {
      if (--writes.current === 0) setWriting(false);
    }
  }

  function changeQuantity(variantId: string, delta: QuantityChange, index: number) {
    void write(() => onChange(variantId, delta), delta === 1 ? undefined : { kind: "removal", id: variantId, index });
  }

  async function changeVariant(oldId: string, newId: string, label: string, combinedQuantity: number) {
    if (replacing.current.has(oldId)) return;
    replacing.current.add(oldId);
    await write(() => onVariant(oldId, newId), { kind: "replacement", id: newId, label, combinedQuantity });
    replacing.current.delete(oldId);
  }

  if (!items.length) return (
    <div className={styles.empty}>
      <Icon name="bag" size={28} />
      <p ref={empty} tabIndex={-1}>Корзина пока пуста.</p>
    </div>
  );

  if (order) return <div className={styles.cart}>
    <OrderDraft order={order} demo={demo} isCurrent={isCurrent}
      onEdit={() => { focusAfterEdit.current = true; invalidate(); }} />
  </div>;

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
            void changeVariant(variantId, choice.id, choice.label, choice.existing ? choice.existing + quantity : 0);
          };

          return (
            <li className={styles.line} key={variantId}>
              {product?.image ? <ProductPhoto product={product} className={styles.photo} sizes="(min-width: 660px) 4.5rem, 4rem" decorative /> : (
                <span className={styles.placeholder}><Icon name="bag" /></span>
              )}
              <div className={styles.details}>
                <h3 tabIndex={-1}>{title}</h3>
                {blocked ? <p className={styles.unavailable}>{product?.options?.length === 0 ? "Товар недоступен" : "Вариант недоступен"} · {quantity} шт.</p> : line && (
                  <p className={styles.price}>
                    <strong>{formatCompactRubles(line.subtotalKopecks)}</strong>
                    {quantity > 1 && <span>{formatCompactRubles(line.priceKopecks)} за шт.</span>}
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
                      onClick={() => changeQuantity(variantId, -1, index)}>
                      <span aria-hidden="true">−</span>
                    </button>
                    <output aria-label="Количество товара">{quantity}</output>
                    <button className="icon-button" type="button" aria-label="Увеличить количество"
                      disabled={quantity >= MAX_QUANTITY} onClick={() => changeQuantity(variantId, 1, index)}>
                      <Icon name="plus" size={17} />
                    </button>
                  </div>
                )}
                <button className={blocked ? "secondary-button" : "icon-button"} type="button" data-remove
                  aria-label={`Удалить ${title}`} onClick={() => changeQuantity(variantId, "remove", index)}>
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
        {writeFailed && <p className={styles.error} role="status">Не удалось изменить корзину. Проверьте позиции и попробуйте ещё раз.</p>}
        {error ? <p className={styles.error} role="alert">{error}</p> : unavailable.size > 0 && (
          <p className={styles.error} role="status">Выберите доступный вариант или удалите недоступные позиции, чтобы подготовить заказ.</p>
        )}
        <button type="button" className={`primary-button ${styles.prepare}`} aria-busy={pending || writing}
          aria-disabled={pending || writing || !canPrepare} onClick={() => {
            if (writes.current || pending || !canPrepare || !isCurrent()) return;
            onPrepare();
            void prepare();
          }}>
          {writing ? "Обновляем корзину…" : pending ? "Проверяем корзину…" : needsConfirmation ? "Подтвердить изменения" : "Подготовить заказ"}
          {!pending && !writing && <Icon name="right" size={18} />}
        </button>
      </div>

    </div>
  );
}
