import { useLayoutEffect, useRef } from "react";
import { ProductPhoto } from "@/entities/product";
import type { Listing } from "@/entities/seller";
import { productPriceLabel } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import { listingStatus } from "./product-detail";
import styles from "./inventory-list.module.css";

type Props = {
  items: Listing[];
  published: boolean;
  busy: boolean;
  open: (item: Listing) => void;
  edit: (item: Listing, triggerId: string) => void;
  actions: (item: Listing, trigger: HTMLButtonElement) => void;
  selection?: {
    ids: ReadonlySet<string>;
    atLimit: boolean;
    toggle: (item: Listing, checked: boolean) => void;
  };
};

function availabilityLabel(stock: number, total: number) {
  if (!stock) return "Нет в наличии";
  return total > 1 ? `${stock} из ${total} в наличии` : "В наличии";
}

export function InventoryList({ items, published, busy, open, edit, actions, selection }: Props) {
  const table = useRef<HTMLTableElement>(null);

  useLayoutEffect(() => {
    let editButton: HTMLButtonElement | null = null;

    const observer = new ResizeObserver(() => {
      if (!editButton || editButton.getClientRects().length) return;
      const active = document.activeElement;
      const fallback = editButton.nextElementSibling;
      stopWatching();
      if ((active === document.body || !active?.getClientRects().length)
        && fallback instanceof HTMLButtonElement && !fallback.disabled && fallback.getClientRects().length) {
        fallback.focus();
      }
    });

    function stopWatching() {
      if (editButton) observer.unobserve(editButton);
      editButton = null;
    }

    function watchFocus(event: FocusEvent) {
      const button = event.target;
      if (button === document.body) return;
      stopWatching();
      if (button instanceof HTMLButtonElement && button.classList.contains(styles.edit) && table.current?.contains(button)) {
        editButton = button;
        observer.observe(button);
      }
    }

    // A pointer press can move focus to the document without focusing a control.
    document.addEventListener("pointerdown", stopWatching);
    document.addEventListener("focusin", watchFocus);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", stopWatching);
      document.removeEventListener("focusin", watchFocus);
    };
  }, []);

  return <table ref={table} className={styles.table} role="table" aria-labelledby="seller-products-title" data-selecting={!!selection}>
    <thead className={styles.head} role="rowgroup">
      <tr className={styles.row} role="row">
        <th className={styles.productHeader} colSpan={2} role="columnheader">Товар</th>
        <th className={styles.sku} scope="col" role="columnheader">Артикул</th>
        <th className={styles.category} scope="col" role="columnheader">Категория</th>
        <th className={styles.price} scope="col" role="columnheader">Цена</th>
        <th className={styles.state} scope="col" role="columnheader">Статус</th>
        <th className={styles.actions} scope="col" role="columnheader"><span className="sr-only">{selection ? "Выбор" : "Действия"}</span></th>
      </tr>
    </thead>
    <tbody role="rowgroup">
      {items.map(item => {
        const stock = item.variants.filter(variant => variant.inStock).length;
        const checked = selection?.ids.has(item.id) ?? false;
        return <tr key={item.id} className={styles.row} role="row" data-picked={checked}>
          <td className={styles.photoCell} role="cell">
            <ProductPhoto product={item} className={styles.photo} sizes="(max-width: 650px) 96px, 64px" as="span" decorative />
          </td>
          <th className={styles.product} role="rowheader" scope="row">
            {selection ? <span className={styles.name}>{item.title}</span> : <button type="button" className={styles.open}
              id={`select-listing-${item.id}`} aria-haspopup="dialog" onClick={() => open(item)} disabled={busy}>{item.title}</button>}
            <span className={styles.metadata}>
              {item.sku && <span className={styles.inlineSku}>{item.sku}</span>}
              {item.category && <span className={styles.inlineCategory}>
                {item.sku && <span aria-hidden="true"> · </span>}{item.category}
              </span>}
            </span>
          </th>
          <td className={styles.sku} role="cell">{item.sku || "—"}</td>
          <td className={styles.category} role="cell">{item.category}</td>
          <td className={styles.price} role="cell">{productPriceLabel(item)}</td>
          <td className={styles.state} role="cell">
            <span className={styles.status} data-live={published && !item.draft && !item.archived}>
              {listingStatus(item, published)}
            </span>
            <span className={styles.availability} data-missing={stock === 0}>{availabilityLabel(stock, item.variants.length)}</span>
          </td>
          <td className={styles.actions} role="cell">
            {selection ? <label className={styles.pick}>
              <input id={`select-listing-${item.id}`} type="checkbox" checked={checked} disabled={busy || (!checked && selection.atLimit)}
                aria-label={`Выбрать товар «${item.title}»`} onChange={event => selection.toggle(item, event.currentTarget.checked)} />
            </label> : <>
              {!item.archived && <button type="button" className={`icon-button ${styles.edit}`} id={`edit-listing-${item.id}`}
                aria-label={`Редактировать товар «${item.title}»`} title="Редактировать" disabled={busy}
                onClick={event => edit(item, event.currentTarget.id)}>
                <Icon name="edit" size={18} />
              </button>}
              <button type="button" className="icon-button" id={`actions-listing-${item.id}`} aria-haspopup="dialog"
                aria-label={`Действия с товаром «${item.title}»`} title="Действия с товаром" disabled={busy}
                onClick={event => actions(item, event.currentTarget)}>
                <Icon name="dots" size={20} />
              </button>
            </>}
          </td>
        </tr>;
      })}
    </tbody>
  </table>;
}
