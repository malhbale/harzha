"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { ProductPhoto } from "@/entities/product";
import type { Listing } from "@/entities/seller";
import { formatCompactRubles } from "@/shared/lib/money";
import { productPriceLabel, propertyValue, variantLabel, variantPrice } from "@/shared/model/product";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import styles from "./products.module.css";

export function CatalogDialog({ title, children, close, className, actions }: {
  title: string;
  children: ReactNode;
  close: () => void;
  className?: string;
  actions?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    closeButton.current?.focus();
    return () => {
      element?.close();
      if (opener instanceof HTMLElement) {
        requestAnimationFrame(() => {
          if (document.activeElement === document.body && opener.isConnected) opener.focus({ preventScroll: true });
        });
      }
    };
  }, []);

  return <dialog ref={dialog} className={`${styles.dialog} ${className ?? ""}`} aria-labelledby={titleId}
    onKeyDown={event => {
      // Repeated native close requests can become non-cancelable. Keep Escape
      // under the same draft confirmation as the explicit close button.
      if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
      event.preventDefault();
      if (!event.repeat) close();
    }}
    onCancel={event => { event.preventDefault(); close(); }}
    onClose={event => {
      // A platform back gesture can still close the native dialog while the
      // caller has only switched it to its confirmation state.
      const element = event.currentTarget;
      if (element === dialog.current && element.isConnected && !element.open) element.showModal();
    }}>
    <div className={styles.detailTop}>
      <h2 id={titleId}>{title}</h2>
      <div className={styles.dialogActions}>
        {actions}
        <button ref={closeButton} className="icon-button" type="button" onClick={close} aria-label="Закрыть">
          <Icon name="close" size={18} />
        </button>
      </div>
    </div>
    {children}
  </dialog>;
}

export function listingStatus(item: Listing, published: boolean) {
  if (item.archived) return "В архиве";
  if (item.draft) return "Черновик";
  return published ? "На витрине" : "Готов к публикации";
}

type ProductDetailProps = {
  item: Listing;
  published: boolean;
  busy: boolean;
  error?: string;
  edit: () => void;
  zoom: (trigger: HTMLButtonElement) => void;
  toggleDraft: () => void;
  duplicate: () => void;
  restore: () => void;
};

export function ProductDetailBody({ item, published, busy, error, edit, zoom, toggleDraft, duplicate, restore }: ProductDetailProps) {
  const inStock = item.variants.some(variant => variant.inStock);
  const showVariants = item.options?.length !== 0 && item.variants.length > 0;
  const variantsTitle = useId();
  const propertiesTitle = useId();

  return <>
    <div className={styles.detailPhotoWrap}>
      <ProductPhoto product={item} className={`${styles.photo} ${styles.detailPhoto}`} maxWidth={960}
        catalogSizes="(width <= 600px) calc(100vw - 30px), calc(min(96vw, 38rem) - 2 * clamp(14px, 1.65vw, 24px) - 2px)" />
      {item.image && <button className="icon-button" type="button" onClick={event => zoom(event.currentTarget)}
        aria-label="Увеличить фото" title="Увеличить фото">
        <Icon name="zoom" size={18} />
      </button>}
    </div>
    <div>
      <p className={styles.sku}>Артикул {item.sku}</p>
      <h3 className={styles.productTitle}>{item.title}</h3>
      <div className={styles.between}>
        <strong className={styles.detailPrice}>{productPriceLabel(item)}</strong>
        <span className={styles.pill} data-stock={inStock}>
          <span className={styles.dot} /> {inStock ? "В наличии" : "Нет в наличии"}
        </span>
      </div>
    </div>
    <div className={styles.detailFoot}>
      {!item.archived && <button className={styles.switch} type="button" role="switch" aria-checked={!item.draft} aria-disabled={busy}
        onClick={toggleDraft}>
        Показывать на витрине <span aria-hidden="true" />
      </button>}
      {!published && !item.archived && !item.draft && <p className={styles.sku}>Товар появится после публикации витрины</p>}
      <div className={styles.detailActions}>
        {item.archived
          ? <button className="secondary-button" type="button" onClick={restore} aria-disabled={busy}>
              Вернуть в каталог
            </button>
          : <button className="primary-button" type="button" onClick={edit} disabled={busy}>
              <Icon name="edit" size={18} /> Редактировать
            </button>}
        <button className="icon-button" type="button" onClick={duplicate} aria-disabled={busy} aria-label="Создать копию" title="Создать копию">
          <Icon name="copy" size={18} />
        </button>
      </div>
      <Feedback error={error} />
    </div>
    <dl className={styles.properties}>
      <div><dt><Icon name="category" size={16} /> Категория</dt><dd>{item.category}</dd></div>
      {showVariants && <div><dt><Icon name="layers" size={16} /> Варианты в наличии</dt>
        <dd>{item.variants.filter(variant => variant.inStock).length} из {item.variants.length}</dd></div>}
      <div><dt><Icon name="shop" size={16} /> Статус</dt><dd>{listingStatus(item, published)}</dd></div>
    </dl>
    {item.description && <p className={styles.description}>{item.description}</p>}
    {!!item.attributes?.length && <section aria-labelledby={propertiesTitle}>
      <h4 id={propertiesTitle}>Характеристики</h4>
      <dl className={styles.detailProperties}>
        {item.attributes.map(property => <div key={property.name}>
          <dt>{property.name}</dt>
          <dd>{propertyValue(property)}</dd>
        </div>)}
      </dl>
    </section>}
    {showVariants && <div>
      <h4 id={variantsTitle}>Варианты</h4>
      <ul className={styles.chips} aria-labelledby={variantsTitle}>
        {item.variants.map(variant =>
          <li key={variant.id}>{variant.swatch && <span style={{ backgroundColor: variant.swatch }} />}
            <p>{variantLabel(item, variant, " · ")}
              <small>{formatCompactRubles(variantPrice(item, variant))} · {variant.inStock ? "В наличии" : "Нет в наличии"}</small>
            </p>
          </li>
      )}</ul>
    </div>}
  </>;
}
