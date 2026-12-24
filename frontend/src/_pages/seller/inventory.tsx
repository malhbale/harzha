"use client";

import { useEffect, useRef, useState } from "react";
import type { Listing } from "@/entities/seller";
import { ProductPhoto } from "@/entities/product";
import { formatRubles } from "@/shared/lib/money";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import type { Send } from "./dashboard";
import { ProductEditor } from "./product-editor";
import styles from "./inventory.module.css";

type Props = {
  items: Listing[];
  categories: string[];
  busy: boolean;
  send: Send;
  clearError: () => void;
  published?: boolean;
  error?: string;
};

export function Inventory({ items, categories, busy, send, clearError, published, error }: Props) {
  const [archive, setArchive] = useState(false);
  const [editor, setEditor] = useState<Listing | null>();
  const [target, setTarget] = useState<Listing>();
  const [pendingItem, setPendingItem] = useState<string>();
  const [success, setSuccess] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const currentTab = useRef<HTMLButtonElement>(null);
  const editorOpener = useRef<string | undefined>(undefined);
  const dialogOpener = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const afterMove = useRef<"tab" | HTMLButtonElement | null>(null);
  const active = items.filter(item => !item.archived);
  const rows = archive ? items.filter(item => item.archived) : active;

  useEffect(() => {
    if (busy || editor !== undefined || !restoreFocus.current) return;
    restoreFocus.current = false;
    const opener = editorOpener.current ? document.getElementById(editorOpener.current) : null;
    const button = opener ?? addButton.current;
    button?.focus();
  }, [busy, editor]);

  useEffect(() => {
    if (busy || pendingItem || !afterMove.current) return;
    const button = afterMove.current === "tab" ? currentTab.current : afterMove.current;
    afterMove.current = null;
    button?.focus();
  }, [busy, pendingItem]);

  function open(item: Listing | null) {
    clearError();
    setSuccess("");
    editorOpener.current = item ? `edit-listing-${item.id}` : undefined;
    setEditor(item);
  }

  function closeEditor() {
    clearError();
    restoreFocus.current = true;
    setEditor(undefined);
  }

  function switchList(next: boolean) {
    clearError();
    setSuccess("");
    setArchive(next);
  }

  async function save(form: FormData) {
    if (await send("save", form, editor?.id)) {
      setArchive(false);
      setSuccess(editor ? "Изменения сохранены." : "Товар добавлен.");
      closeEditor();
    }
  }

  async function move(item: Listing, trigger: HTMLButtonElement) {
    setPendingItem(item.id);
    setSuccess("");
    const moved = await send("archive", undefined, item.id, !archive);
    if (moved) {
      setSuccess(archive ? "Товар возвращён в каталог." : "Товар перенесён в архив.");
    }
    afterMove.current = moved ? "tab" : trigger;
    setPendingItem(undefined);
  }

  async function remove() {
    if (!target) return;
    setPendingItem(target.id);
    if (await send("delete", undefined, target.id)) {
      setSuccess("Товар удалён.");
      setTarget(undefined);
    }
    setPendingItem(undefined);
  }

  function askToRemove(item: Listing, trigger: HTMLButtonElement) {
    clearError();
    setSuccess("");
    dialogOpener.current = trigger;
    setTarget(item);
  }

  if (editor !== undefined) {
    const currentCategory = editor ? items.find(item => item.id === editor.id)?.category : undefined;
    return <ProductEditor item={editor} currentCategory={currentCategory} categories={categories} busy={busy} error={error}
      cancel={closeEditor} save={save} />;
  }

  return <section className={styles.inventory} aria-label="Список товаров">
    <div className={styles.toolbar}>
      <div className={styles.views} role="group" aria-label="Показать товары">
        <button ref={archive ? undefined : currentTab} type="button" className="option" aria-pressed={!archive}
          onClick={() => switchList(false)} disabled={busy}>
          {!archive && <Icon name="check" size={18} />} Каталог · {active.length}
        </button>
        <button ref={archive ? currentTab : undefined} type="button" className="option" aria-pressed={archive}
          onClick={() => switchList(true)} disabled={busy}>
          {archive && <Icon name="check" size={18} />} Архив · {items.length - active.length}
        </button>
      </div>
      <button ref={addButton} type="button" className="primary-button" disabled={busy} onClick={() => open(null)}>
        <Icon name="plus" /> Добавить товар
      </button>
    </div>

    <Feedback error={target ? undefined : error} success={success} />

    {rows.length ? <ul className={styles.rows}>
      {rows.map(item => {
        const inStock = item.variants.some(variant => variant.inStock);
        const moving = pendingItem === item.id && !target;
        return <li key={item.id} className={styles.row}>
          <div className={styles.rowInfo}>
            <ProductPhoto product={item} className={styles.thumbnail} decorative />
            <div className={styles.rowCopy}>
              <h2 id={`listing-${item.id}`}>{item.title}</h2>
              <p>{item.category}</p>
              <strong className={styles.price}>{formatRubles(item.priceKopecks)}</strong>
              <div className={styles.statuses}>
                <span data-live={published && !item.draft && !item.archived}>
                  {item.draft ? "Черновик" : item.archived ? "В архиве" : published ? "На витрине" : "Готов к публикации"}
                </span>
                <span data-stock={inStock}>{inStock ? "В наличии" : "Нет в наличии"}</span>
              </div>
            </div>
          </div>
          <div className={styles.rowActions}>
            {!archive && <button type="button" className="secondary-button" disabled={busy} id={`edit-listing-${item.id}`}
              aria-describedby={`listing-${item.id}`} onClick={() => open(item)}>
              Изменить
            </button>}
            <button type="button" className="option" disabled={busy} aria-busy={moving} aria-describedby={`listing-${item.id}`}
              onClick={event => void move(item, event.currentTarget)}>
              {moving ? archive ? "Возвращаем…" : "Переносим…" : archive ? "Вернуть в каталог" : "В архив"}
            </button>
            {archive && <button type="button" className={`option ${styles.danger}`} disabled={busy}
              aria-describedby={`listing-${item.id}`} onClick={event => askToRemove(item, event.currentTarget)}>
              <Icon name="trash" size={18} /> Удалить
            </button>}
          </div>
        </li>;
      })}
    </ul> : <div className={styles.empty}>
      <Icon name="products" size={28} />
      <h2>{archive ? "Архив пуст" : items.length ? "Все товары в архиве" : "В каталоге пока нет товаров"}</h2>
      <p>{archive ? "Здесь будут товары, которые вы уберёте из каталога."
        : items.length ? "Добавьте новый товар или верните товар из архива."
        : "Добавьте фото, цену и варианты первого товара."}</p>
    </div>}

    {target && <DeleteDialog item={target} busy={busy} error={error} remove={remove} opener={dialogOpener.current}
      cancel={() => { clearError(); setTarget(undefined); }} restoreTo={currentTab} />}
  </section>;
}

function DeleteDialog({ item, busy, error, remove, cancel, opener, restoreTo }: {
  item: Listing;
  busy: boolean;
  error?: string;
  remove: () => Promise<void>;
  cancel: () => void;
  opener: HTMLButtonElement | null;
  restoreTo: { current: HTMLButtonElement | null };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    cancelButton.current?.focus();
    return () => {
      element.close();
      if (opener?.isConnected) opener.focus();
      else restoreTo.current?.focus();
    };
  }, [opener, restoreTo]);

  useEffect(() => {
    if (error && !busy) cancelButton.current?.focus();
  }, [busy, error]);

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="delete-product-title"
    aria-describedby="delete-product-details" onCancel={event => { event.preventDefault(); if (!busy) cancel(); }}>
    <div className={styles.dialogBody}>
      <h2 id="delete-product-title">Удалить товар?</h2>
      <p id="delete-product-details">Товар «{item.title}» и его фотографии будут удалены навсегда.</p>
      <Feedback error={error} />
      <div className={styles.formActions}>
        <button ref={cancelButton} type="button" className="secondary-button" disabled={busy} onClick={cancel}>Отмена</button>
        <button type="button" className={`option ${styles.danger}`} aria-busy={busy} disabled={busy} onClick={() => void remove()}>
          <Icon name="trash" size={18} /> {busy ? "Удаляем…" : "Удалить навсегда"}
        </button>
      </div>
    </div>
  </dialog>;
}
