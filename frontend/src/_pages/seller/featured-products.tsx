import { useId, useLayoutEffect, useRef, useState } from "react";
import { ProductPhoto, type Product } from "@/entities/product";
import { MAX_PINNED_PRODUCTS } from "@/shared/model/appearance";
import { Icon } from "@/shared/ui/icon";
import { moveFeaturedProduct, searchFeaturedProducts } from "./featured-products-model";
import styles from "./featured-products.module.css";

const PAGE_SIZE = 5;
type RowAction = "up" | "down" | "remove";
type FocusTarget = "search" | { index: number; action: RowAction };

function focusControl(control: HTMLElement | null | undefined) {
  control?.focus({ preventScroll: true });
  control?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
}

function ProductName({ product }: { product: Product }) {
  const details = [product.category, product.sku].filter(Boolean).join(" · ");
  return <div className={styles.productName}>
    <strong>{product.title}</strong>
    {details && <small className={styles.muted}>{details}</small>}
  </div>;
}

export function FeaturedProducts({ products, ids, onChange }: {
  products: Product[];
  ids: string[];
  onChange: (ids: string[]) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [announcement, setAnnouncement] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const resultsList = useRef<HTMLUListElement>(null);
  const summary = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const pendingFocus = useRef<FocusTarget | null>(null);
  const byId = new Map(products.map(product => [product.id, product]));
  const available = products.filter(product => !ids.includes(product.id));
  const results = searchFeaturedProducts(available, query);
  const atLimit = ids.length >= MAX_PINNED_PRODUCTS;
  const missing = ids.some(productId => !byId.has(productId));

  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    let field: HTMLElement | null | undefined;
    if (target === "search") field = search.current;
    else {
      const row = list.current?.children[target.index];
      field = row?.querySelector<HTMLButtonElement>(`[data-action=${target.action}]:not(:disabled)`)
        ?? row?.querySelector<HTMLButtonElement>("[data-action]:not(:disabled)");
    }
    focusControl(field ?? summary.current ?? status.current);
  }, [ids]);

  function pin(product: Product) {
    if (atLimit || ids.includes(product.id) || !byId.has(product.id)) return;
    const hasMoreSlots = ids.length + 1 < MAX_PINNED_PRODUCTS && available.length > 1;
    pendingFocus.current = hasMoreSlots ? "search" : { index: ids.length, action: "remove" };
    setAnnouncement(`Товар «${product.title}» закреплён на позиции ${ids.length + 1}.`);
    onChange([...ids, product.id]);
  }

  function move(index: number, direction: -1 | 1, title: string) {
    const next = moveFeaturedProduct(ids, index, direction);
    if (next === ids) return;
    pendingFocus.current = { index: index + direction, action: direction === -1 ? "up" : "down" };
    setAnnouncement(`Товар «${title}» перемещён на позицию ${index + direction + 1}.`);
    onChange(next);
  }

  function remove(index: number, product?: Product) {
    pendingFocus.current = { index: Math.min(index, ids.length - 2), action: "remove" };
    setAnnouncement(product ? `Закрепление товара «${product.title}» снято.` : "Недоступный товар убран из списка.");
    onChange(ids.filter((_, position) => position !== index));
  }

  return <div className={styles.content}>
    <p className={styles.muted}>Закреплённые товары появятся в начале каталога. Листаемая обложка использует этот же порядок.</p>
    {missing && <p id="featured-products-error" className={styles.error} role="alert">
      Уберите недоступные товары из списка, чтобы сохранить оформление.
    </p>}
    <p className={`${styles.muted} ${styles.status}`} ref={status} tabIndex={-1}>
      Закреплено {ids.length} из {MAX_PINNED_PRODUCTS}.
      {atLimit && available.length > 0 ? " Снимите закрепление, чтобы добавить другой товар."
        : !products.length ? " Закреплять можно товары на витрине."
        : !available.length && !missing ? " Все товары витрины закреплены." : ""}
    </p>
    {ids.length > 0 && <ol ref={list} className={styles.list} role="list" aria-label="Порядок закреплённых товаров">
      {ids.map((productId, index) => {
        const product = byId.get(productId);
        return <li className={styles.pinned} key={productId}>
          <div className={styles.item}>
            <span className={styles.position} aria-hidden="true">{index + 1}</span>
            {product?.image ? <ProductPhoto product={product} as="span" className={styles.photo} decorative loading="lazy" sizes="44px" />
              : <span className={`${styles.photo} ${styles.placeholder}`} aria-hidden="true"><Icon name="products" size={17} /></span>}
            {product ? <ProductName product={product} /> : <strong className={styles.unavailable}>Недоступный товар</strong>}
          </div>
          <div className={styles.actions}>
            {product ? <>
              <button type="button" className="icon-button" data-action="up" disabled={index === 0}
                aria-label={`Переместить выше «${product.title}»`} title="Переместить выше" onClick={() => move(index, -1, product.title)}>
                <span className={styles.up}><Icon name="down" size={18} /></span>
              </button>
              <button type="button" className="icon-button" data-action="down" disabled={index === ids.length - 1}
                aria-label={`Переместить ниже «${product.title}»`} title="Переместить ниже" onClick={() => move(index, 1, product.title)}>
                <Icon name="down" size={18} />
              </button>
              <button type="button" className="icon-button" data-action="remove" aria-label={`Снять закрепление «${product.title}»`}
                title="Снять закрепление" onClick={() => remove(index, product)}><Icon name="close" size={18} /></button>
            </> : <button type="button" className={`option ${styles.more}`} data-action="remove"
              aria-label={`Убрать недоступный товар с позиции ${index + 1}`} onClick={() => remove(index)}>Убрать</button>}
          </div>
        </li>;
      })}
    </ol>}
    {!atLimit && available.length > 0 && <details className={styles.picker}>
      <summary ref={summary}><Icon name="plus" size={18} /> <span>Добавить товар</span> <Icon name="down" size={16} /></summary>
      <div className={styles.options}>
        <label htmlFor={`${id}-search`}>Поиск по названию, артикулу или категории</label>
        <input ref={search} id={`${id}-search`} type="search" className="control" value={query} maxLength={100}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
          }}
          onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE); }} />
        {results.length ? <ul ref={resultsList} className={styles.list} aria-label="Товары для закрепления" role="list">
          {results.slice(0, limit).map(product => <li className={styles.result} key={product.id}>
            <ProductName product={product} />
            <button type="button" className="icon-button" aria-label={`Закрепить «${product.title}»`}
              title="Закрепить товар" onClick={() => pin(product)}><Icon name="plus" size={18} /></button>
          </li>)}
        </ul> : <p className={styles.muted} role="status">Среди незакреплённых товаров ничего не найдено.</p>}
        {results.length > limit && <button type="button" className={`option ${styles.more}`} onClick={() => {
          setLimit(limit + PAGE_SIZE);
          requestAnimationFrame(() => focusControl(resultsList.current?.children[limit]?.querySelector("button")));
        }}>Показать ещё</button>}
      </div>
    </details>}
    <p className="sr-only" role="status">{announcement}</p>
  </div>;
}
