"use client";

import { useEffect, useRef, useState, type FocusEvent, type FormEvent, type ReactNode, type RefObject } from "react";
import type { Listing } from "@/entities/seller";
import { ProductPhoto } from "@/entities/product";
import { MAX_CATEGORY_MOVE, type CategoryMove, type CategoryMoveResult } from "@/shared/model/category-move";
import { variantPrice } from "@/shared/model/product";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { CategoryMoveDialog } from "./category-move-dialog";
import type { Send } from "./dashboard";
import { InventoryList } from "./inventory-list";
import { afterCategoryRename, matches, searchListing, type Mode } from "./metrics";
import { MoveSelection } from "./move-selection";
import { changeMoveSelection } from "./move-selection-model";
import { CatalogDialog, ProductDetailBody } from "./product-detail";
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
  searchRef: RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (query: string) => void;
  mode: Mode;
  setMode: (mode: Mode) => void;
  resetKey: number;
  selection?: { id: string };
  onEditing: (value: boolean) => void;
  onProductDirty: (value: boolean) => void;
  moveItems: (input: CategoryMove) => Promise<CategoryMoveResult | undefined>;
  categoryOrderRevision: string;
  moveError?: string;
  onMoveDirty: (dirty: boolean) => void;
};

type Sort = "" | "asc" | "desc";
type Overlay = { type: "filters" } | { type: "zoom"; id: string } | { type: "actions" | "delete"; id: string; triggerId?: string };
type ItemAction = "archive" | "delete" | "draft" | "stock" | "duplicate";
type RowTrigger = { itemId: string; triggerId?: string };
type FocusTarget = RowTrigger | "mode" | "create" | "choose" | "moveStatus" | "moveNotice";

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

export function Inventory({
  items, categories, categoryChange, busy, send, clearError, published = false, error, hero, searchRef, query, setQuery, mode, setMode, resetKey,
  selection, onEditing, onProductDirty, categoryRefs, categoryRequest, moveItems, categoryOrderRevision, moveError, onMoveDirty,
}: Props) {
  const [sort, setSort] = useState<Sort>("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const [detailId, setDetailId] = useState("");
  const [editor, setEditor] = useState<Listing | null>();
  const [overlay, setOverlay] = useState<Overlay>();
  const [success, setSuccess] = useState("");
  const [focusRequest, setFocusRequest] = useState<FocusTarget>();
  const [picked, setPicked] = useState<Listing[]>();
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveNotice, setMoveNotice] = useState<{ message: string; success?: boolean }>();
  const addButton = useRef<HTMLButtonElement>(null);
  const activeTab = useRef<HTMLButtonElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const moveToolbar = useRef<HTMLDivElement>(null);
  const moveStatus = useRef<HTMLParagraphElement>(null);
  const moveFeedback = useRef<HTMLParagraphElement>(null);
  const editorOpener = useRef<RowTrigger | undefined>(undefined);
  const originalCategoryId = useRef<string | undefined>(undefined);

  const hasItems = items.length > 0;
  const search = query.trim();
  const rows = items.filter(item => matches(item, mode) && (!category || category === item.category) &&
    searchListing(item, search));
  if (sort) rows.sort((a, b) => (priceForSort(a) - priceForSort(b)) * (sort === "asc" ? 1 : -1));

  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const start = currentPage * pageSize;
  const shown = rows.slice(start, start + pageSize);
  const choosing = picked !== undefined && !hero;
  const moveDirty = !!picked?.length;
  const chosenIds = new Set(picked?.map(item => item.id));
  const chosenOnPage = shown.filter(item => chosenIds.has(item.id)).length;
  const detailItem = items.find(item => item.id === detailId);
  const overlayItem = overlay && "id" in overlay ? items.find(item => item.id === overlay.id) : undefined;
  const focusFilter = focusRequest === "mode" || (typeof focusRequest === "object" && !shown.some(item => item.id === focusRequest.itemId));

  const resetFilters = () => { setCategory(""); setSort(""); setPage(0); };

  useEffect(() => {
    resetFilters();
    setSuccess("");
    setMoveNotice(undefined);
  }, [resetKey]);

  useEffect(() => { onMoveDirty(moveDirty); }, [moveDirty, onMoveDirty]);

  useEffect(() => { setPage(0); }, [query]);

  useEffect(() => {
    if (!categoryRequest || editor !== undefined) return;
    setPage(0);
    setSort("");
    setCategory(categoryRequest.name);
    setSuccess("");
    setMoveNotice(undefined);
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
    setDetailId(selection.id);
    // Each selection is a request dispatched after the parent resets search and mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection]);

  useEffect(() => {
    if (detailId && !detailItem) {
      setDetailId("");
      setFocusRequest("mode");
    }
    if (overlay && "id" in overlay && !overlayItem) {
      setOverlay(undefined);
      setFocusRequest("mode");
    }
  }, [detailId, detailItem, overlay, overlayItem]);

  useEffect(() => {
    if (busy || editor !== undefined || overlay || moveOpen || !focusRequest) return;
    if (focusFilter && detailItem) {
      setDetailId("");
      return;
    }
    if (!detailItem) {
      if (focusFilter) (activeTab.current ?? addButton.current)?.focus();
      else if (focusRequest === "create") addButton.current?.focus();
      else if (focusRequest === "choose") (chooseButton.current ?? addButton.current)?.focus();
      else if (focusRequest === "moveStatus") moveStatus.current?.focus();
      else if (focusRequest === "moveNotice") moveFeedback.current?.focus();
      else if (typeof focusRequest === "object") {
        const { itemId, triggerId } = focusRequest;
        const trigger = triggerId ? document.getElementById(triggerId) : null;
        const row = document.getElementById(`select-listing-${itemId}`);
        (trigger?.getClientRects().length ? trigger : row && !row.matches(":disabled") ? row : activeTab.current ?? addButton.current)?.focus();
      }
    }
    setFocusRequest(undefined);
  }, [busy, detailItem, editor, focusFilter, focusRequest, moveOpen, overlay]);

  function openEditor(item: Listing | null, triggerId?: string) {
    clearError();
    setSuccess("");
    setOverlay(undefined);
    setMoveOpen(false);
    setDetailId("");
    editorOpener.current = item ? { itemId: item.id, triggerId } : undefined;
    originalCategoryId.current = item ? categoryRefs.find(entry => entry.name === item.category)?.id : undefined;
    setEditor(item);
    onEditing(true);
  }

  function closeEditor() {
    clearError();
    setFocusRequest(editorOpener.current ?? "create");
    setEditor(undefined);
    onEditing(false);
  }

  async function save(form: FormData) {
    if (await send("save", form, editor?.id)) {
      if (!editor) {
        setMode("all");
        setQuery("");
        resetFilters();
      }
      setSuccess(editor ? "Изменения сохранены." : form.get("draft") === "true" ? "Товар сохранён как черновик." : "Товар добавлен.");
      closeEditor();
    }
  }

  function switchMode(nextMode: Mode) {
    clearError();
    setSuccess("");
    setMoveNotice(undefined);
    setPage(0);
    setMode(nextMode);
  }

  function selectProduct(item: Listing) {
    clearError();
    setSuccess("");
    setDetailId(item.id);
  }

  function openOverlay(next: Overlay, trigger?: HTMLButtonElement) {
    trigger?.focus({ preventScroll: true });
    clearError();
    setSuccess("");
    setOverlay(next);
  }

  function closeOverlay() {
    if (busy) return;
    clearError();
    if (overlay?.type === "delete") setOverlay({ ...overlay, type: "actions" });
    else {
      setOverlay(undefined);
      if (overlay?.type === "actions" && overlay.triggerId) setFocusRequest({ itemId: overlay.id, triggerId: overlay.triggerId });
    }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const order = form.get("sort");
    const stock = form.get("stock");
    if (stock === "out" || stock === "stock" || stock === "all") setMode(stock);
    setSort(order === "asc" || order === "desc" ? order : "");
    setCategory(String(form.get("category") ?? ""));
    setPage(0);
    setMoveNotice(undefined);
    closeOverlay();
  }

  function changePage(next: number) {
    setPage(next);
    if (choosing) {
      const first = rows[next * pageSize];
      setFocusRequest(first ? { itemId: first.id } : "moveStatus");
    }
  }

  function changePicked(batch: Listing[], checked: boolean) {
    if (busy) return;
    setPicked(previous => previous && changeMoveSelection(previous, batch, checked));
  }

  function closeMove() {
    clearError();
    setMoveOpen(false);
  }

  function reviewMove(next: Listing[]) {
    setPicked(next);
    if (next.length > 0) return;
    closeMove();
    setMoveNotice({ message: "Выбранные товары удалены. Выберите другие товары." });
    setFocusRequest("moveNotice");
  }

  function doneMove(result: CategoryMoveResult) {
    closeMove();
    setPicked(undefined);
    setMode("all");
    setQuery("");
    setSort("");
    setPage(0);
    setCategory(result.movedTo.name);
    setMoveNotice({ message: result.movedCount > 0 ? `Перенесено: ${result.movedCount}. Категория «${result.movedTo.name}».`
      : `Все выбранные товары уже в категории «${result.movedTo.name}».`, success: true });
    setFocusRequest("moveNotice");
  }

  function keepFocusVisible(event: FocusEvent<HTMLElement>) {
    const toolbar = moveToolbar.current;
    const target = event.target;
    if (!toolbar || toolbar.contains(target)) return;
    requestAnimationFrame(() => {
      if (target !== document.activeElement || !toolbar.isConnected) return;
      const bounds = toolbar.getBoundingClientRect();
      const focus = target.getBoundingClientRect();
      if (focus.top < bounds.bottom + 5 && focus.bottom > bounds.top) {
        window.scrollBy({ top: focus.top - bounds.bottom - 5, behavior: "instant" });
      }
    });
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
    setFocusRequest(action === "duplicate" || action === "delete" ? "mode"
      : { itemId: item.id, triggerId: overlay?.type === "actions" ? overlay.triggerId : undefined });
    if (action === "duplicate") {
      resetFilters();
      setQuery("");
      setMode("draft");
    }
  }

  function renderDetail(item: Listing) {
    return <ProductDetailBody item={item} published={published} busy={busy} error={!overlay ? error : undefined}
      edit={() => openEditor(item)}
      zoom={trigger => openOverlay({ type: "zoom", id: item.id }, trigger)}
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

  const create = <button ref={addButton} type="button" className={`primary-button ${styles.create}`} aria-label="Добавить товар"
    onClick={() => openEditor(null)} disabled={busy}>
    <Icon name="plus" size={18} /> <span>Добавить<span className={styles.createNoun}> товар</span></span>
  </button>;

  if (!hasItems && hero) return <>{hero(create)}</>;
  const Heading = hero ? "h2" : "h1";

  return <>
    {hero?.(create)}
    <section id="seller-products" className={styles.catalog} aria-labelledby="seller-products-title" data-overview={!!hero}
      onFocusCapture={keepFocusVisible}>
      <div className={styles.toolbar}>
        <Heading id="seller-products-title" tabIndex={-1}>Товары</Heading>
        <div className={styles.toolbarActions}>
          {hasItems && !hero && !choosing && <button className={`secondary-button ${styles.choose}`} type="button"
            ref={chooseButton} disabled={busy} onClick={() => {
              setPicked([]);
              setSuccess("");
              setMoveNotice(undefined);
              setFocusRequest("moveStatus");
            }}><Icon name="check" size={17} /> Выбрать</button>}
          {create}
        </div>
      </div>
      {hasItems && <div className={styles.controls}>
        <div className={styles.searchControls}>
          <label className={`control ${styles.search}`}>
            <Icon name="search" size={19} />
            <input ref={searchRef} type="search" value={query} disabled={busy} maxLength={100}
              placeholder="Товар или артикул" aria-label="Поиск по товарам" onChange={event => {
                setMoveNotice(undefined);
                setQuery(event.target.value);
              }} />
          </label>
          <button type="button" className={`secondary-button ${styles.filterButton}`}
            onClick={event => openOverlay({ type: "filters" }, event.currentTarget)} disabled={busy}
            aria-label="Фильтры и сортировка" title="Фильтры и сортировка" aria-haspopup="dialog"
            data-active={!!(category || sort || mode === "stock" || mode === "out")}>
            <Icon name="filter" size={18} /> <span>Фильтры</span>
          </button>
        </div>
        <div className={styles.filters} role="group" aria-label="Показать товары">
          {modes.map(([value, label]) => <button key={value} ref={mode === value ? activeTab : undefined} type="button"
            aria-pressed={mode === value} onClick={() => switchMode(value)} disabled={busy}>
            {label}
          </button>)}
        </div>
      </div>}
      {(category || sort || search) && <div className={styles.applied}>
        <span>{[category, sort === "asc" ? "Сначала дешевле" : sort === "desc" ? "Сначала дороже" : ""].filter(Boolean).join(" · ")}</span>
        <button type="button" aria-label="Сбросить фильтры" onClick={() => {
          setQuery("");
          resetFilters();
          setMoveNotice(undefined);
          activeTab.current?.focus();
        }}>Сбросить</button>
      </div>}
      <Feedback error={overlay || detailItem ? undefined : error} success={detailItem ? undefined : success} />
      {moveNotice && <p className={moveNotice.success ? "feedback" : styles.moveNotice}
        ref={moveFeedback} tabIndex={-1} role="status">{moveNotice.message}</p>}
      {choosing && <MoveSelection count={chosenIds.size} pageCount={chosenOnPage} pageSize={shown.length} busy={busy}
        toolbarRef={moveToolbar} statusRef={moveStatus} changePage={checked => changePicked(shown, checked)}
        open={button => {
          button.focus({ preventScroll: true });
          clearError();
          setMoveOpen(true);
        }} finish={() => {
          setPicked(undefined);
          setMoveNotice(undefined);
          setFocusRequest("choose");
        }} />}
      {shown.length > 0 ? <InventoryList items={shown} busy={busy} published={published}
        selection={choosing ? { ids: chosenIds, atLimit: chosenIds.size >= MAX_CATEGORY_MOVE,
          toggle: (item, checked) => changePicked([item], checked) } : undefined}
        open={selectProduct} edit={openEditor} actions={(item, trigger) =>
          openOverlay({ type: "actions", id: item.id, triggerId: trigger.id }, trigger)} /> : <div className={styles.empty}>
        <Icon name={mode === "archive" ? "archive" : "products"} size={28} />
        <p>{!hasItems ? "Здесь появятся добавленные товары." : search || category ? "Ничего не найдено"
          : mode === "archive" ? "Архив пуст" : "В этом списке пока нет товаров"}</p>
        {mode !== "all" && <button className="secondary-button" type="button" onClick={() => switchMode("all")}>Все товары</button>}
      </div>}
      {hasItems && <div className={styles.pagination}>
        <p role="status">{rows.length > pageSize ? `${start + 1}–${start + shown.length} из ${rows.length}` : `Товаров: ${rows.length}`}</p>
        {lastPage > 0 && <div className={styles.paginationActions}>
          <button className="icon-button" type="button" aria-label="Предыдущая страница" disabled={currentPage === 0 || busy}
            onClick={() => changePage(currentPage - 1)}><Icon name="left" size={16} /></button>
          <button className="icon-button" type="button" aria-label="Следующая страница" disabled={currentPage === lastPage || busy}
            onClick={() => changePage(currentPage + 1)}><Icon name="right" size={16} /></button>
        </div>}
      </div>}
    </section>

    {moveOpen && choosing && !!picked?.length && <CategoryMoveDialog selected={picked} items={items} categories={categoryRefs}
      orderRevision={categoryOrderRevision} busy={busy} error={moveError} clearError={clearError}
      close={closeMove} review={reviewMove} move={moveItems} done={doneMove} />}

    {detailItem && <CatalogDialog title="Карточка товара" className={styles.sheet} close={() => {
      if (busy) return;
      clearError();
      setDetailId("");
      setFocusRequest({ itemId: detailItem.id });
    }} actions={<button className="icon-button" type="button" aria-label="Действия с товаром" title="Действия с товаром"
      aria-haspopup="dialog" disabled={busy} onClick={event => openOverlay({ type: "actions", id: detailItem.id }, event.currentTarget)}>
      <Icon name="dots" size={18} />
    </button>}>
      {renderDetail(detailItem)}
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
          className={`${styles.photo} ${styles.zoomPhoto}`} original />)}
    </CatalogDialog>}

    {(overlay?.type === "actions" || overlay?.type === "delete") && overlayItem
      && <CatalogDialog title={overlayItem.title} close={closeOverlay}>
      <div className={styles.menu}>
        {!overlayItem.archived && <button type="button" disabled={busy} onClick={() => openEditor(overlayItem, overlay.triggerId)}>
          <Icon name="edit" size={18} /> Редактировать
        </button>}
        {!overlayItem.archived && <button type="button" aria-disabled={busy} onClick={() => void update(overlayItem, "draft")}>
          <Icon name="eye" size={18} />
          {overlayItem.draft ? published ? "Показать на витрине" : "Подготовить к публикации" : "Перенести в черновики"}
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
          onClick={event => openOverlay({ ...overlay, type: "delete" }, event.currentTarget)}>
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
