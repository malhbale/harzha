"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Listing } from "@/entities/seller";
import { ProductPhoto } from "@/entities/product";
import { productPriceLabel, variantPrice } from "@/shared/model/product";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import type { Send } from "./dashboard";
import { afterCategoryRename, matches, searchListing, type Mode } from "./metrics";
import { CatalogDialog, listingStatus, ProductDetailBody } from "./product-detail";
import { ProductEditor } from "./product-editor";
import type { CategoryChange, CategoryRef, CategoryRequest } from "./product-form";
import styles from "./products.module.css";

type Props = {
  items: Listing[];
  categories: string[];
  categoryRefs: CategoryRef[];
  categoryChange?: CategoryChange;
  categoryRequest?: CategoryRequest;
  busy: boolean;
  send: Send;
  clearError: () => void;
  published?: boolean;
  error?: string;
  hero?: (addProduct: ReactNode) => ReactNode;
  query: string;
  setQuery: (query: string) => void;
  mode: Mode;
  setMode: (mode: Mode) => void;
  resetKey: number;
  selection?: { id: string };
  onEditing: (value: boolean) => void;
  onProductDirty: (value: boolean) => void;
};

type Sort = "" | "asc" | "desc";
type Overlay = { type: "filters" } | { type: "actions" | "zoom" | "delete"; id: string };
type ItemAction = "archive" | "delete" | "draft" | "stock" | "duplicate";

const compactDetail = "(max-width: 1099px)";
const pageSize = 12;

function stockActionLabel(item: Listing) {
  const inStock = item.variants.some(variant => variant.inStock);
  if (item.options?.length === 0) {
    return inStock ? "Отметить товар как отсутствующий" : "Отметить товар в наличии";
  }
  return inStock ? "Отметить все варианты как отсутствующие" : "Вернуть все варианты в наличие";
}

function priceForSort(item: Listing) {
  const available = item.variants.filter(variant => variant.inStock);
  const candidates = available.length ? available : item.variants;
  return candidates.length ? Math.min(...candidates.map(variant => variantPrice(item, variant))) : item.priceKopecks;
}

function availabilityLabel(item: Listing) {
  const count = item.variants.filter(variant => variant.inStock).length;
  if (!count) return "Нет в наличии";
  if (item.variants.length > 1) return `${count} из ${item.variants.length} в наличии`;
  return "В наличии";
}

export function Inventory({
  items, categories, categoryChange, busy, send, clearError, published = false, error, hero, query, setQuery, mode, setMode, resetKey,
  selection, onEditing, onProductDirty, categoryRefs, categoryRequest,
}: Props) {
  const [sort, setSort] = useState<Sort>("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [mobileId, setMobileId] = useState("");
  const [editor, setEditor] = useState<Listing | null>();
  const [overlay, setOverlay] = useState<Overlay>();
  const [success, setSuccess] = useState("");
  const [focusRequest, setFocusRequest] = useState<{ itemId: string; toFilter: boolean }>();
  const addButton = useRef<HTMLButtonElement>(null);
  const activeTab = useRef<HTMLButtonElement>(null);
  const editorOpener = useRef("");
  const originalCategoryId = useRef<string | undefined>(undefined);
  const restoreFocus = useRef(false);

  const hasItems = items.length > 0;
  const search = query.trim();
  const rows = items.filter(item => matches(item, mode) && (!category || category === item.category) &&
    searchListing(item, search));
  if (sort) rows.sort((a, b) => (priceForSort(a) - priceForSort(b)) * (sort === "asc" ? 1 : -1));

  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const start = currentPage * pageSize;
  const shown = rows.slice(start, start + pageSize);
  const selected = shown.find(item => item.id === selectedId) ?? shown[0];
  const mobileItem = items.find(item => item.id === mobileId);
  const overlayItem = overlay && "id" in overlay ? items.find(item => item.id === overlay.id) : undefined;
  const focusFilter = focusRequest && (focusRequest.toFilter || !shown.some(item => item.id === focusRequest.itemId));

  const resetFilters = () => { setCategory(""); setSort(""); setPage(0); };

  useEffect(() => {
    resetFilters();
    setSelectedId("");
    setSuccess("");
  }, [resetKey]);

  useEffect(() => { setPage(0); }, [query]);

  useEffect(() => {
    if (!categoryRequest || editor !== undefined) return;
    setPage(0);
    setSort("");
    setCategory(categoryRequest.name);
    setSelectedId("");
    setSuccess("");
    if (categoryRequest.create) openEditor(null);
    else requestAnimationFrame(() => document.getElementById("seller-products-title")?.focus({ preventScroll: true }));
    // This is a one-off navigation request, not a filter to reapply on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryRequest]);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(""), 5000);
    return () => window.clearTimeout(timer);
  }, [success]);

  useEffect(() => {
    if (!categoryChange) return;
    const { previous, name } = categoryChange;
    setCategory(value => value === previous ? name : value);
  }, [categoryChange]);

  useEffect(() => {
    // Both local edits and conflicts from another tab can deliver a renamed
    // category. Only advance the product revision for the very same category
    // and only if every other value in the saved product is unchanged.
    const current = categoryRefs.find(entry => entry.id === originalCategoryId.current);
    if (!current) return;
    setEditor(item => item && item.category !== current.name
      ? afterCategoryRename(item, items.find(row => row.id === item.id), current.name)
      : item);
  }, [items, categoryRefs]);

  useEffect(() => {
    if (!selection) return;
    const index = items.filter(item => matches(item, mode)).findIndex(item => item.id === selection.id);
    if (index < 0) return;
    resetFilters();
    setPage(Math.floor(index / pageSize));
    setSelectedId(selection.id);
    if (window.matchMedia(compactDetail).matches) setMobileId(selection.id);
    // Each selection is a request dispatched after the parent resets search and mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection]);

  useEffect(() => {
    const media = window.matchMedia(compactDetail);
    const closeOnResize = () => { if (!media.matches) setMobileId(""); };
    media.addEventListener("change", closeOnResize);
    return () => media.removeEventListener("change", closeOnResize);
  }, []);

  useEffect(() => {
    if (busy || editor !== undefined || !restoreFocus.current) return;
    restoreFocus.current = false;
    const opener = editorOpener.current ? document.getElementById(editorOpener.current) : null;
    if (hero && !editorOpener.current) {
      document.getElementById("seller-overview")?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } else (opener ?? addButton.current)?.focus();
  }, [busy, editor, hero]);

  useEffect(() => {
    if (busy || !focusRequest) return;
    if (focusFilter && mobileId) {
      setMobileId("");
      return;
    }
    if (focusFilter) activeTab.current?.focus();
    setFocusRequest(undefined);
  }, [busy, focusFilter, focusRequest, mobileId]);

  function openEditor(item: Listing | null, triggerId?: string) {
    clearError();
    setSuccess("");
    setOverlay(undefined);
    setMobileId("");
    editorOpener.current = triggerId ?? (item ? `select-listing-${item.id}` : "");
    originalCategoryId.current = item ? categoryRefs.find(entry => entry.name === item.category)?.id : undefined;
    if (item) setSelectedId(item.id);
    setEditor(item);
    onEditing(true);
  }

  function closeEditor() {
    clearError();
    restoreFocus.current = true;
    setEditor(undefined);
    onEditing(false);
  }

  async function save(form: FormData) {
    if (await send("save", form, editor?.id)) {
      if (!editor) {
        setMode("all");
        setQuery("");
        setSelectedId("");
        resetFilters();
      }
      setSuccess(editor ? "Изменения сохранены." : form.get("draft") === "true" ? "Товар сохранён как черновик." : "Товар добавлен.");
      closeEditor();
    }
  }

  function switchMode(nextMode: Mode) {
    clearError();
    setSuccess("");
    setPage(0);
    setMode(nextMode);
  }

  function selectProduct(item: Listing) {
    clearError();
    setSuccess("");
    setSelectedId(item.id);
    if (window.matchMedia(compactDetail).matches) setMobileId(item.id);
  }

  function openOverlay(next: Overlay) {
    clearError();
    setSuccess("");
    setOverlay(next);
  }

  function closeOverlay() {
    if (busy) return;
    clearError();
    setOverlay(overlay?.type === "delete" ? { type: "actions", id: overlay.id } : undefined);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const order = form.get("sort");
    const stock = form.get("stock");
    if (stock === "out" || stock === "stock" || stock === "all") setMode(stock);
    setSort(order === "asc" || order === "desc" ? order : "");
    setCategory(String(form.get("category") ?? ""));
    setSelectedId("");
    setPage(0);
    closeOverlay();
  }

  async function update(item: Listing, action: ItemAction) {
    if (busy) return;
    setSuccess("");
    const inStock = item.variants.some(variant => variant.inStock);
    const next = {
      archive: !item.archived,
      delete: false,
      draft: !item.draft,
      stock: !inStock,
      duplicate: false,
    }[action];

    const form = new FormData();
    if (item.revision) form.set("revision", item.revision);
    if (!await send(action, form, item.id, next)) return;

    const messages = {
      archive: next ? "Товар перенесён в архив." : "Товар возвращён в каталог.",
      delete: "Товар удалён.",
      draft: next ? "Товар перенесён в черновики." : published ? "Товар виден на витрине." : "Товар готов к публикации.",
      stock: item.options?.length === 0
        ? next ? "Товар отмечен в наличии." : "Товар отмечен как отсутствующий."
        : next ? "Все варианты отмечены в наличии." : "Все варианты отмечены как отсутствующие.",
      duplicate: "Копия сохранена в черновиках.",
    };
    setSuccess(messages[action]);
    setOverlay(undefined);
    setFocusRequest({ itemId: item.id, toFilter: action === "duplicate" || action === "delete" });
    if (action === "duplicate") {
      setSelectedId("");
      resetFilters();
      setQuery("");
      setMode("draft");
    }
  }

  function renderDetail(item: Listing, mobile = false) {
    return <ProductDetailBody item={item} published={published} busy={busy} error={mobile && !overlay ? error : undefined}
      edit={() => openEditor(item)}
      zoom={() => openOverlay({ type: "zoom", id: item.id })}
      toggleDraft={() => void update(item, "draft")}
      duplicate={() => void update(item, "duplicate")}
      restore={() => void update(item, "archive")} />;
  }

  if (editor !== undefined) {
    return <ProductEditor item={editor} items={items} currentCategory={editor?.category ?? category} categories={categoryRefs}
      categoryChange={categoryChange} published={published} clearError={clearError}
      busy={busy} error={error} cancel={closeEditor} save={save} onProductDirty={onProductDirty} />;
  }

  const modes: [Mode, string][] = [["all", "Все"], ["live", published ? "На витрине" : "Готовы"], ["draft", "Черновики"]];
  if (mode === "out") modes.push(["out", "Нет в наличии"]);
  if (mode === "stock") modes.push(["stock", "В наличии"]);
  modes.push(["archive", "Архив"]);

  const create = <button ref={addButton} type="button" className="primary-button" onClick={() => openEditor(null)} disabled={busy}>
    <Icon name="plus" size={18} /> Добавить товар
  </button>;

  if (!hasItems && hero) return <>{hero(create)}</>;
  const Heading = hero ? "h2" : "h1";

  return <>
    {hero?.(create)}
    <div className={styles.layout} data-detail={!!selected}>
      <section id="seller-products" className={styles.catalog} aria-labelledby="seller-products-title">
        <div className={styles.toolbar}>
          <Heading id="seller-products-title" tabIndex={-1}>Товары</Heading>
          <div className={styles.toolbarActions}>
            {hasItems && <button type="button" className="icon-button" onClick={() => openOverlay({ type: "filters" })} disabled={busy}
              aria-label="Фильтры и сортировка" title="Фильтры и сортировка" aria-haspopup="dialog" data-active={!!(category || sort)}>
              <Icon name="filter" size={18} />
            </button>}
            {create}
          </div>
        </div>
        {hasItems && <div className={styles.filters} role="group" aria-label="Показать товары">
          {modes.map(([value, label]) => <button key={value} ref={mode === value ? activeTab : undefined} type="button"
            aria-pressed={mode === value} onClick={() => switchMode(value)} disabled={busy}>
            {label}
          </button>)}
        </div>}
        {(category || sort || search) && <div className={styles.applied}>
          <span>{[search && `«${search}»`, category, sort === "asc" ? "Сначала дешевле" : sort === "desc" ? "Сначала дороже" : ""].filter(Boolean).join(" · ")}</span>
          <button type="button" onClick={() => { setQuery(""); resetFilters(); activeTab.current?.focus(); }}>Сбросить</button>
        </div>}
        <Feedback error={overlay || mobileItem ? undefined : error} success={success} />
        {shown.length > 0 ? <ul className={styles.cards}>
          {shown.map(item => <li key={item.id} data-selected={item.id === selected?.id}>
            <button className={styles.card} type="button" id={`select-listing-${item.id}`} aria-pressed={item.id === selected?.id}
              onClick={() => selectProduct(item)} disabled={busy}>
              <ProductPhoto product={item} className={styles.photo} sizes="64px" as="span" decorative />
              <span className={styles.cardName}>
                <strong>{item.title}</strong>
                <span>{item.category}</span>
              </span>
              <strong className={styles.cardPrice}>{productPriceLabel(item)}</strong>
              <span className={styles.cardState}>
                <span className={styles.state} data-live={published && !item.draft && !item.archived}>
                  {listingStatus(item, published)}
                </span>
                {!item.archived && <span className={styles.cardAvailability}
                  data-missing={!item.variants.some(variant => variant.inStock)}>{availabilityLabel(item)}</span>}
              </span>
            </button>
            {item.archived ? <button className="icon-button" type="button"
              disabled={busy} aria-label={`Действия с товаром «${item.title}»`} aria-haspopup="dialog" onClick={() => openOverlay({ type: "actions", id: item.id })}>
              <Icon name="dots" />
            </button> : <button id={`edit-listing-${item.id}`} type="button" className="icon-button"
              aria-label={`Редактировать товар «${item.title}»`} title="Редактировать" disabled={busy}
              onClick={event => openEditor(item, event.currentTarget.id)}>
              <Icon name="edit" size={18} />
            </button>}
          </li>)}
        </ul> : <div className={styles.empty}>
          <Icon name={mode === "archive" ? "archive" : "products"} size={28} />
          <p>{!hasItems ? "Здесь появятся добавленные товары." : search || category ? "Ничего не найдено"
            : mode === "archive" ? "Архив пуст" : "В этом списке пока нет товаров"}</p>
          {mode !== "all" && <button className="secondary-button" type="button" onClick={() => switchMode("all")}>Все товары</button>}
        </div>}
        {hasItems && <div className={styles.pagination}>
          <p role="status">{rows.length > pageSize ? `${start + 1}–${start + shown.length} из ${rows.length}` : `Товаров: ${rows.length}`}</p>
          <div className={styles.paginationActions}>
            {lastPage > 0 && <>
              <button className="icon-button" type="button" aria-label="Предыдущая страница" disabled={currentPage === 0 || busy}
                onClick={() => setPage(currentPage - 1)}><Icon name="left" size={16} /></button>
              <button className="icon-button" type="button" aria-label="Следующая страница" disabled={currentPage === lastPage || busy}
                onClick={() => setPage(currentPage + 1)}><Icon name="right" size={16} /></button>
            </>}
          </div>
        </div>}
      </section>

    {selected && <aside className={styles.detail} aria-labelledby="seller-product-detail">
      <div className={styles.detailTop}>
        <h2 id="seller-product-detail">Карточка товара</h2>
        <button className="icon-button" type="button" aria-label="Действия с товаром" title="Действия с товаром"
          aria-haspopup="dialog" disabled={busy} onClick={() => openOverlay({ type: "actions", id: selected.id })}>
          <Icon name="dots" size={18} />
        </button>
      </div>
      {renderDetail(selected)}
    </aside>}
    </div>

    {mobileItem && <CatalogDialog title="Карточка товара" className={styles.sheet} close={() => {
      if (!busy) { clearError(); setMobileId(""); }
    }} actions={<button className="icon-button" type="button" aria-label="Действия с товаром" title="Действия с товаром"
          aria-haspopup="dialog" disabled={busy} onClick={() => openOverlay({ type: "actions", id: mobileItem.id })}>
          <Icon name="dots" size={18} />
        </button>}>
      {renderDetail(mobileItem, true)}
      <Feedback success={success} />
    </CatalogDialog>}

    {hasItems && overlay?.type === "filters" && <CatalogDialog title="Фильтры и сортировка" close={closeOverlay}>
      <form className={styles.filterForm} onSubmit={applyFilters}>
        <label>Категория
          <select className="control" name="category" defaultValue={category}>
            <option value="">Все категории</option>
            {categories.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Наличие
          <select className="control" name="stock" defaultValue={mode === "stock" || mode === "out" ? mode : ""}>
            {mode !== "stock" && mode !== "out" && <option value="">Не менять статус</option>}
            <option value="all">Все товары</option>
            <option value="stock">В наличии</option>
            <option value="out">Нет в наличии</option>
          </select>
        </label>
        <label>Порядок товаров
          <select className="control" name="sort" defaultValue={sort}>
            <option value="">Сначала новые</option><option value="asc">Сначала дешевле</option><option value="desc">Сначала дороже</option>
          </select>
        </label>
        <button className="primary-button" type="submit">Применить</button>
      </form>
    </CatalogDialog>}

    {overlay?.type === "zoom" && overlayItem && <CatalogDialog title={overlayItem.title} close={closeOverlay} className={styles.zoom}>
      {[overlayItem.image, ...(overlayItem.gallery ?? [])].filter(Boolean).map((image, index) =>
        <ProductPhoto key={image} product={{ ...overlayItem, image, title: `${overlayItem.title} · фото ${index + 1}` }}
          className={`${styles.photo} ${styles.zoomPhoto}`} />)}
    </CatalogDialog>}

    {(overlay?.type === "actions" || overlay?.type === "delete") && overlayItem
      && <CatalogDialog title={overlayItem.title} close={closeOverlay}>
      <div className={styles.menu}>
        {!overlayItem.archived && <button type="button" disabled={busy} onClick={() => openEditor(overlayItem)}>
          <Icon name="edit" size={18} /> Редактировать
        </button>}
        <button type="button" aria-disabled={busy} onClick={() => void update(overlayItem, "duplicate")}>
          <Icon name="copy" size={18} /> Создать копию
        </button>
        {!overlayItem.archived && <button type="button" aria-disabled={busy} onClick={() => void update(overlayItem, "stock")}>
          <Icon name="products" size={18} />
          {stockActionLabel(overlayItem)}
        </button>}
        <button type="button" aria-disabled={busy} onClick={() => void update(overlayItem, "archive")}>
          <Icon name="archive" size={18} /> {overlayItem.archived ? "Вернуть в каталог" : "Переместить в архив"}
        </button>
        {overlayItem.archived && <button type="button" disabled={busy} className={styles.danger}
          onClick={() => openOverlay({ type: "delete", id: overlayItem.id })}>
          <Icon name="trash" size={18} /> Удалить
        </button>}
      </div>
      <Feedback error={overlay.type === "actions" ? error : undefined} />
    </CatalogDialog>}

    {overlay?.type === "delete" && overlayItem && <CatalogDialog title="Удалить товар?" close={closeOverlay}>
      <p>Товар «{overlayItem.title}» и его фотографии будут удалены навсегда.</p>
      <Feedback error={error} />
      <div className={styles.detailActions}>
        <button className="secondary-button" type="button" disabled={busy} onClick={closeOverlay}>Отмена</button>
        <button className={`secondary-button ${styles.danger}`} type="button" aria-disabled={busy} aria-busy={busy}
          onClick={() => void update(overlayItem, "delete")}>{busy ? "Удаляем…" : "Удалить навсегда"}</button>
      </div>
    </CatalogDialog>}
  </>;
}
