import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Listing } from "@/entities/seller";
import { isReservedCategory } from "@/shared/model/product";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { CategoryOrder } from "./category-order";
import { reconcileCategoryOrder, visibleCategoryCounts } from "./category-order-model";
import type { Send } from "./dashboard";
import type { CategoryRef, CategoryRequest } from "./product-form";
import styles from "./dashboard.module.css";
import orderStyles from "./category-order.module.css";

type Props = {
  active: boolean;
  categories: CategoryRef[];
  editingProduct: boolean;
  openProducts: (request?: CategoryRequest) => void;
  items: Listing[];
  send: Send;
  busy: boolean;
  saving: boolean;
  error?: string;
  clearError: () => void;
  setDirty: (dirty: boolean) => void;
  orderIds: string[];
  orderRevision: string;
  orderError?: string;
  savingOrder: boolean;
  published: boolean;
};

type Edit = CategoryRef & ({ kind: "rename"; value: string; missing?: boolean } | { kind: "remove" });
const plurals = new Intl.PluralRules("ru");

function itemCount(count: number) {
  const plural = plurals.select(count);
  return `${count} ${plural === "one" ? "товар" : plural === "few" ? "товара" : "товаров"}`;
}

export function Categories({ active, categories, items, send, busy, saving, error, clearError, setDirty,
  editingProduct, openProducts, orderIds, orderRevision, orderError, savingOrder, published }: Props) {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [created, setCreated] = useState<string>();
  const [edit, setEdit] = useState<Edit>();
  const [target, setTarget] = useState<string>();
  const [success, setSuccess] = useState<string>();
  const [unavailableRemoval, setUnavailableRemoval] = useState<string>();
  const [orderOpen, setOrderOpen] = useState(false);
  const [orderDirty, setOrderDirty] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);
  const management = useRef<HTMLDivElement>(null);
  const createInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const renameInput = useRef<HTMLInputElement>(null);
  const createSubmit = useRef<HTMLButtonElement>(null);
  const renameSubmit = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const orderOpener = useRef<HTMLButtonElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const renameNotice = useRef<HTMLParagraphElement>(null);
  const removalNotice = useRef<HTMLParagraphElement>(null);
  const missing = Boolean(edit && !categories.some(category => category.revision === edit.revision) && !(saving && target === edit.name));
  const missingRename = edit?.kind === "rename" && (missing || edit.missing) ? edit : undefined;
  const missingRenameName = missingRename?.name;
  const missingRemoval = edit?.kind === "remove" && missing ? edit.name : unavailableRemoval;
  const hasEdit = Boolean(edit && (edit.kind === "rename" || !missing));
  const dirty = Boolean(name) || (edit?.kind === "rename" && edit.value !== edit.name) || orderDirty;
  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);
  useEffect(() => {
    const action = document.activeElement;
    if (busy || !error || !(action instanceof HTMLButtonElement) || !management.current?.contains(action) ||
      !action.classList.contains(styles.categorySubmit)) return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === action) action.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [busy, error]);
  useEffect(() => {
    if (!missing || !edit) return;
    if (edit.kind === "remove") {
      setUnavailableRemoval(edit.name);
      setEdit(undefined);
    } else if (!edit.missing) {
      // Reusing a name in another tab must not revive the original edit.
      setEdit({ ...edit, missing: true });
    }
  }, [edit, missing]);
  useEffect(() => {
    if (!active || !(missingRenameName || missingRemoval)) return;
    // Wait for the dashboard's scroll reset when returning to this section.
    const frame = requestAnimationFrame(() => {
      const notice = missingRenameName ? renameNotice.current : removalNotice.current;
      const panel = missingRenameName ? notice?.parentElement : notice;
      if (!notice || !panel?.getClientRects().length || document.querySelector("dialog[open]")) return;
      notice.focus({ preventScroll: true });
      const bounds = panel.getBoundingClientRect();
      const viewport = window.visualViewport;
      const offset = viewport?.offsetTop ?? 0;
      const style = getComputedStyle(notice);
      const top = offset + parseFloat(style.scrollMarginBlockStart);
      const bottom = offset + (viewport?.height ?? window.innerHeight) - parseFloat(style.scrollMarginBlockEnd);
      if (bounds.height > bottom - top || bounds.top < top) {
        window.scrollBy({ top: bounds.top - top, behavior: "instant" });
      } else if (bounds.bottom > bottom) {
        window.scrollBy({ top: bounds.bottom - bottom, behavior: "instant" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [active, missingRenameName, missingRemoval]);
  const counts = new Map<string, number>();
  const archived = new Map<string, number>();
  for (const item of items) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    if (item.archived) archived.set(item.category, (archived.get(item.category) ?? 0) + 1);
  }
  const byId = new Map(categories.map(category => [category.id, category]));
  const savedOrder = reconcileCategoryOrder(orderIds, [...byId.keys()]);
  const normalizedQuery = query.trim().toLowerCase();
  const shown = savedOrder.flatMap(id => {
    const category = byId.get(id);
    return category?.name.toLowerCase().includes(normalizedQuery) ? [category] : [];
  });
  const recentlyCreated = created && categories.find(category => category.name === created);

  function clearMessages() {
    clearError();
    setCreated(undefined);
    setSuccess(undefined);
    setOrderSuccess(false);
    setUnavailableRemoval(undefined);
  }

  function closeOrder() {
    clearError();
    setOrderOpen(false);
    setOrderDirty(false);
    requestAnimationFrame(() => {
      if (!orderOpener.current && active && !document.querySelector("dialog[open]")) listHeading.current?.focus();
    });
  }

  async function saveOrder(ids: string[], baseRevision: string) {
    const form = new FormData();
    form.set("revision", baseRevision);
    form.set("categoryOrderIds", JSON.stringify(ids));
    if (!await send("categoryOrder", form)) return;
    closeOrder();
    setOrderSuccess(true);
  }

  function cancelEdit() {
    clearMessages();
    setEdit(undefined);
    requestAnimationFrame(() => {
      const field = opener.current?.isConnected ? opener.current : createInput.current;
      field?.focus();
    });
  }

  async function change(previous: string, value: string, revision?: string) {
    clearMessages();
    setTarget(previous);
    const form = new FormData();
    form.set("previous", previous);
    form.set("name", value);
    if (revision) form.set("categoryRevision", revision);
    if (!await send("category", form)) return false;
    setQuery("");
    setSuccess(previous ? value ? "Категория переименована." : "Категория удалена." : "Категория добавлена.");
    return true;
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const value = name.trim();
    if (busy || hasEdit || !value) return;
    createSubmit.current?.focus();
    if (!await change("", value)) return;
    form.reset();
    setCreated(value);
    setName("");
    requestAnimationFrame(() => createInput.current?.focus());
  }

  async function saveEdit(value: string) {
    if (!edit || busy || missing || missingRename || (edit.kind === "remove" && (counts.get(edit.name) ?? 0) > 0)) return;
    if (!await change(edit.name, value, edit.revision)) return;
    setEdit(undefined);
    requestAnimationFrame(() => createInput.current?.focus());
  }

  return <div className={styles.management} ref={management}>
    <section className={styles.panel} aria-labelledby="create-category">
      <h2 id="create-category">Новая категория</h2>
      <p className={styles.muted}>Категории объединяют товары на витрине. Достаточно названия.</p>
      <form className={styles.inlineForm} onSubmit={create}>
        <label className={styles.field}>
          Название категории
          <input ref={createInput} className="control" required maxLength={48} placeholder="Например, книги"
            value={name} disabled={busy || hasEdit} onChange={event => {
              setName(event.target.value);
              clearMessages();
            }} />
        </label>
        <div className={styles.actions}>
          <button ref={createSubmit} type="submit" className={`primary-button ${styles.categorySubmit}`}
            disabled={hasEdit || !name.trim()} aria-disabled={busy} aria-busy={saving && target === ""}>
            {saving && target === "" ? "Добавляем…" : <><Icon name="plus" size={18} /> Добавить</>}
          </button>
          {name && !hasEdit && <button type="button" className="secondary-button" disabled={busy} onClick={() => {
            setName("");
            clearMessages();
            createInput.current?.focus();
          }}>Отмена</button>}
        </div>
      </form>
      <Feedback error={target === "" ? error : undefined} success={success} />
      {recentlyCreated && !editingProduct && <button type="button" className={styles.categoryLink} disabled={busy}
        onClick={() => openProducts({ name: recentlyCreated.name, create: true })}>
        <Icon name="plus" size={18} /> Добавить товар в «{recentlyCreated.name}»
      </button>}
      {editingProduct && <div className={styles.resumeProduct}>
        <p className={styles.muted}>У вас открыт товар. Вы можете выбрать категорию в его карточке.</p>
        <button type="button" className={styles.categoryLink} disabled={busy} onClick={() => openProducts()}>
          К открытому товару <Icon name="right" size={18} />
        </button>
      </div>}
    </section>
    <section className={styles.panel} aria-labelledby="category-list">
      <div className={styles.panelHeading}>
        <div className={orderStyles.heading}>
          <h2 id="category-list" ref={listHeading} tabIndex={-1}>Категории магазина</h2>
          {categories.length >= 2 && !hasEdit && <button ref={orderOpener} type="button" className="secondary-button"
            aria-haspopup="dialog" disabled={busy} onClick={event => {
              clearMessages();
              event.currentTarget.focus();
              setOrderOpen(true);
            }}>Порядок на витрине</button>}
        </div>
        {counts.size > 0 && <p className={styles.muted}>Удалить можно только пустую категорию. Товары в архиве тоже учитываются.</p>}
      </div>
      {orderSuccess && <Feedback success={published ? "Порядок категорий сохранён."
        : "Порядок категорий сохранён. Витрина пока скрыта."} />}
      {(categories.length > 5 || query) && <label className={`control ${styles.categorySearch}`}>
        <Icon name="search" size={18} />
        <input ref={searchInput} type="search" value={query} onChange={event => setQuery(event.target.value)} disabled={busy || hasEdit}
          aria-label="Поиск по категориям" placeholder="Найти категорию" maxLength={48} />
      </label>}
      {missingRename && <div className={styles.categoryEditor}>
        <p ref={renameNotice} tabIndex={-1} role="alert" className={`feedback ${styles.categoryNotice}`}>
          Категория «{missingRename.name}» изменилась в другой вкладке.
        </p>
        <p className={styles.muted} id="category-missing-help">Название из черновика можно скопировать. Чтобы продолжить работу со списком, нажмите «Отмена».</p>
        <label className={styles.field}>Новое название
          <input className="control" value={missingRename.value} maxLength={48} aria-describedby="category-missing-help"
            disabled={busy} onChange={event => setEdit({ ...missingRename, value: event.target.value })} />
        </label>
        <div className={styles.actions}>
          <button type="button" className="secondary-button" disabled={busy} onClick={cancelEdit}>Отмена</button>
        </div>
      </div>}
      {missingRemoval && <p ref={removalNotice} tabIndex={-1} className={`${styles.muted} ${styles.categoryNotice}`} role="status">
        Категория «{missingRemoval}» изменилась. Подтверждение удаления закрыто.
      </p>}
      {shown.length ? <ul className={styles.categoryList}>
        {shown.map(entry => {
          const category = entry.name;
          const count = counts.get(category) ?? 0;
          const archive = archived.get(category) ?? 0;
          const editing = edit?.revision === entry.revision && !missingRename;
          const savingRow = saving && target === category;
          return <li key={entry.id}>
            <div className={styles.categoryRow}>
              <div>
                <h3>{category}</h3>
                {count && !editingProduct ? <button className={styles.categoryLink} type="button" disabled={busy || hasEdit}
                  aria-label={`Открыть товары категории «${category}»`} onClick={() => openProducts({ name: category, create: false })}>
                  {itemCount(count)}{archive > 0 && ` · в архиве ${archive}`} <Icon name="right" size={16} />
                </button> : <p className={styles.muted}>{itemCount(count)}{archive > 0 && ` · в архиве ${archive}`}</p>}
                {isReservedCategory(category) && <p className={styles.muted}>
                  Название зарезервировано для общей вкладки «Все». Переименуйте эту категорию.
                </p>}
              </div>
              <div className={styles.actions}>
                {!editingProduct && <button type="button" className="option" disabled={busy || hasEdit}
                  aria-label={`Добавить товар в категорию «${category}»`} onClick={() => openProducts({ name: category, create: true })}>
                  <Icon name="plus" size={17} /> Товар
                </button>}
                <button type="button" className="icon-button" disabled={busy || hasEdit} aria-expanded={editing && edit.kind === "rename"}
                  aria-label={`Переименовать категорию «${category}»`} onClick={event => {
                    opener.current = event.currentTarget;
                    clearMessages();
                    setEdit({ ...entry, kind: "rename", value: category });
                    requestAnimationFrame(() => renameInput.current?.focus());
                  }} title="Переименовать категорию"><Icon name="edit" size={18} /></button>
                <button type="button" className={`icon-button ${styles.danger}`} disabled={busy || hasEdit || count > 0}
                  aria-expanded={editing && edit.kind === "remove"}
                  aria-label={`Удалить категорию «${category}»`}
                  title={count ? "В категории есть товары" : "Удалить категорию"} onClick={event => {
                    opener.current = event.currentTarget;
                    clearMessages();
                    setEdit({ ...entry, kind: "remove" });
                  }}><Icon name="trash" size={18} /></button>
              </div>
            </div>
            {editing && edit.kind === "rename" && <form className={styles.categoryEditor} onSubmit={event => {
              event.preventDefault();
              const value = edit.value.trim();
              if (!busy && value && value !== category) {
                renameSubmit.current?.focus();
                void saveEdit(value);
              }
            }}>
              <label className={styles.field}>Новое название
                <input ref={renameInput} className="control" name="name" value={edit.value} required maxLength={48}
                  disabled={busy} onChange={event => {
                    setEdit({ ...edit, value: event.target.value });
                    clearMessages();
                  }} />
              </label>
              <div className={styles.actions}>
                <button ref={renameSubmit} type="submit" className={`primary-button ${styles.categorySubmit}`}
                  disabled={!edit.value.trim() || edit.value.trim() === category} aria-disabled={busy} aria-busy={savingRow}>
                  {savingRow ? "Сохраняем…" : "Сохранить название"}
                </button>
                <button type="button" className="secondary-button" disabled={busy} onClick={cancelEdit}>Отмена</button>
              </div>
              <Feedback error={target === category ? error : undefined} />
            </form>}
            {editing && edit.kind === "remove" && <div className={styles.categoryEditor}>
              <p>Удалить категорию «{category}»?</p>
              <div className={styles.actions}>
                <button autoFocus type="button" className="secondary-button" disabled={busy} onClick={cancelEdit}>Отмена</button>
                <button type="button" className={`secondary-button ${styles.danger} ${styles.categorySubmit}`}
                  aria-disabled={busy || count > 0} aria-busy={savingRow}
                  onClick={() => void saveEdit("")}>{savingRow ? "Удаляем…" : "Удалить категорию"}</button>
              </div>
              <Feedback error={target === category ? error : undefined} />
            </div>}
          </li>;
        })}
      </ul> : query ? <div>
        <p className={styles.muted} role="status">Таких категорий нет.</p>
        <button type="button" className={styles.categoryLink} onClick={() => {
          setQuery("");
          requestAnimationFrame(() => (searchInput.current ?? createInput.current)?.focus());
        }}>Сбросить поиск</button>
      </div> : <p className={styles.muted}>Категорий пока нет. Добавьте первую, чтобы сгруппировать товары.</p>}
    </section>
    {orderOpen && <CategoryOrder categories={categories} visible={visibleCategoryCounts(items)} counts={counts} published={published}
      savedIds={savedOrder} revision={orderRevision} busy={busy} saving={savingOrder} error={orderError}
      setDirty={setOrderDirty} clearError={clearError} close={closeOrder} save={saveOrder} />}
  </div>;
}
