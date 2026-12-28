"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import type { Listing } from "@/entities/seller";
import type { Appearance, ShopSettings } from "@/shared/model/appearance";
import type { CategoryMove, CategoryMoveResult } from "@/shared/model/category-move";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { HarzhaLogo } from "@/shared/ui/harzha-logo";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { ShopLogo } from "@/widgets/storefront";
import { logout } from "./actions";
import { Categories } from "./categories";
import { Inventory } from "./inventory";
import type { CategoryChange, CategoryRef, CategoryRequest } from "./product-form";
import { Settings } from "./settings";
import { SellerNavigation } from "./seller-navigation";
import { publicationBlocker } from "./publication";
import { ShopVisibility } from "./shop-visibility";
import { matches, metrics, type Mode } from "./metrics";
import { DashboardDialog, WidgetForm, useWidgets, type Panel } from "./dashboard-dialog";
import styles from "./overview.module.css";

const Designer = dynamic(() => import("./designer").then(module => module.Designer), {
  loading: () => <p role="status">Загружаем конструктор…</p>,
});

type Catalog = {
  items: Listing[];
  published: boolean;
  appearance: Appearance;
  categories: string[];
  categoryRefs: CategoryRef[];
  categoryOrderIds: string[];
  settings: ShopSettings;
  revisions: Record<"appearance" | "settings" | "publish" | "categoryOrder", string>;
};
type Action = "draft" | "stock" | "duplicate" | "publish" | "archive" | "delete" | "save" |
  "appearance" | "category" | "categoryOrder" | "moveCategory" | "settings";
export type Send = (action: Exclude<Action, "moveCategory">, form?: FormData, id?: string, on?: boolean) => Promise<boolean>;

const sections = {
  overview: { title: "Обзор", group: "" },
  inventory: { title: "Товары", group: "Каталог" },
  categories: { title: "Категории", group: "Каталог" },
  design: { title: "Конструктор витрины", group: "Витрина" },
  settings: { title: "Настройки", group: "" },
} as const;
export type Section = keyof typeof sections;

function useNavigationLayout(owner: string) {
  const shell = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const key = "harzha:compact-menu:" + owner;
  useEffect(() => {
    try { setCollapsed(localStorage.getItem(key) === "1"); }
    catch { /* The full menu also works without storage. */ }
  }, [key]);

  useLayoutEffect(() => {
    const root = shell.current;
    const navigation = root?.querySelector<HTMLElement>("[data-seller-navigation]");
    const header = root?.querySelector<HTMLElement>("[data-seller-header]");
    if (!root || !navigation || !header) return;
    // At large text sizes the real tab bar can be taller than its default.
    const measure = () => {
      const height = getComputedStyle(navigation).position === "fixed" ? navigation.offsetHeight : 0;
      root.style.setProperty("--nav-clearance", height + "px");
      root.style.setProperty("--seller-header-height", header.offsetHeight + "px");
    };
    const observer = new ResizeObserver(measure);
    observer.observe(navigation);
    observer.observe(header);
    measure();
    return () => observer.disconnect();
  }, []);

  function toggle() {
    setCollapsed(!collapsed);
    try { localStorage.setItem(key, collapsed ? "0" : "1"); }
    catch { /* Keep the choice for this tab. */ }
  }
  return { shell, collapsed, toggle };
}

function useLeaveConfirmation(changed: boolean) {
  useLayoutEffect(() => {
    if (!changed) return;
    const url = window.location.href;
    const navigation = (window as Window & { navigation?: { currentEntry: { index: number } } }).navigation;
    const position = (): number => navigation?.currentEntry.index ?? window.history.state?.harzhaIndex ?? 0;
    const originIndex = position();
    let returning = false;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function onHistory(event: Event) {
      const leaving = window.location.href !== url;
      if (!returning && (!leaving || window.confirm("Покинуть кабинет? Несохранённые изменения пропадут."))) return;
      // Traversal already changed the address. Restore the original entry before
      // App Router unmounts the editor, without rewriting the history stack.
      event.preventDefault();
      returning = leaving;
      if (!returning) return;
      const delta = originIndex - position();
      if (delta) window.history.go(delta);
    }
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("harzha:history", onHistory);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("harzha:history", onHistory);
    };
  }, [changed]);
}

// A response from a different section can include a newer server snapshot.
// Keep the original values and revision until the seller resolves the edit.
function useEditorBase<T>(saved: T, revision: string) {
  const [base, setBase] = useState<{ saved: T; revision: string }>();
  const setDirty = useCallback((dirty: boolean) => {
    setBase(previous => dirty ? previous ?? { saved, revision } : undefined);
  }, [saved, revision]);

  return {
    dirty: !!base,
    saved: base?.saved ?? saved,
    revision: base?.revision ?? revision,
    hasConflict: !!base && base.revision !== revision,
    setDirty,
    onResolve(choice: "discard" | "keep") {
      setBase(choice === "discard" ? undefined : { saved, revision });
    },
  };
}

export function Dashboard({ owner, initial }: { owner: string; initial: Catalog }) {
  const [catalog, setCatalog] = useState(initial);
  const { items, published, appearance, categories, categoryRefs, categoryOrderIds, settings, revisions } = catalog;
  const [section, setSection] = useState<Section>("overview");
  const { shell, collapsed, toggle } = useNavigationLayout(owner);
  const [visited, setVisited] = useState<Section[]>([]);
  const [panel, setPanel] = useState<Panel>();
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<Mode>("all");
  const [selection, setSelection] = useState<{ id: string }>();
  const [categoryChange, setCategoryChange] = useState<CategoryChange>();
  const [categoryRequest, setCategoryRequest] = useState<CategoryRequest>();
  const [resetKey, setResetKey] = useState(0);
  const [widgets, setWidgets] = useWidgets(owner);
  const search = useRef<HTMLInputElement>(null);
  const searchRequested = useRef(false);
  const [pending, setPending] = useState<Action>();
  const [failure, setFailure] = useState<{ action: Action; message: string }>();
  const [publication, setPublication] = useState("");
  const [copy, setCopy] = useState<{ message: string; manual?: string }>();
  const designBase = useEditorBase(appearance, revisions.appearance);
  const infoBase = useEditorBase(settings, revisions.settings);
  const [productDirty, setProductDirty] = useState(false);
  const [moveDirty, setMoveDirty] = useState(false);
  const [categoryDirty, setCategoryDirty] = useState(false);
  const dirty = designBase.dirty;
  const unsavedSections = { overview: false, inventory: productDirty || moveDirty, categories: categoryDirty, design: dirty, settings: infoBase.dirty };
  const unsaved = Object.values(unsavedSections).some(Boolean);
  useLeaveConfirmation(unsaved);
  const running = useRef(false);
  const workspace = useRef<HTMLElement>(null);
  const lastSection = useRef(section);
  const router = useRouter();
  const active = items.filter(item => matches(item, "live"));
  const categoryNames = new Map(categoryRefs.map(entry => [entry.id, entry.name]));
  const categoryOrder = categoryOrderIds.flatMap(id => categoryNames.get(id) ?? []);
  const alerts = items.filter(item => matches(item, "out"));
  const contacts = !!(settings.whatsappPhone || settings.telegramUsername);
  const listing = section === "overview" || section === "inventory";
  const current = listing && editing ? "inventory" : section;
  const location = sections[current];
  const busy = pending !== undefined;
  const path = "/" + owner;
  const blocker = publicationBlocker({ published, activeCount: active.length, dirty: unsavedSections, editing });

  useEffect(() => {
    if (lastSection.current === section) return;
    lastSection.current = section;
    if (searchRequested.current && search.current) {
      searchRequested.current = false;
      search.current.focus();
      return;
    }
    if (document.activeElement !== search.current && !document.querySelector("dialog[open]")) {
      workspace.current?.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }, [section]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" ||
          document.querySelector("dialog[open]") || !items.length || editing || busy) return;
      event.preventDefault();
      if (!listing) {
        searchRequested.current = true;
        show("inventory");
      } else search.current?.focus();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [listing, items.length, editing, busy]);

  useEffect(() => {
    if (copy?.manual || (!copy && !publication)) return;
    const timeout = window.setTimeout(() => { setCopy(undefined); setPublication(""); }, 3500);
    return () => window.clearTimeout(timeout);
  }, [copy, publication]);

  async function submit(action: Action, form = new FormData(), id = "", on = false): Promise<boolean | CategoryMoveResult> {
    if (running.current) return false;
    running.current = true;
    setPending(action);
    setFailure(undefined);
    form.set("expectedOwner", owner);
    if (action === "appearance") form.set("revision", designBase.revision);
    if (action === "settings") form.set("revision", infoBase.revision);
    if (action === "publish" && on) form.set("revision", revisions.publish);
    form.set("action", action);
    if (action !== "moveCategory") {
      form.set("id", id);
      form.set("on", String(on));
    }
    try {
      const response = await fetch("/api/catalog", { method: "POST", headers: { "x-harzha": "catalog" }, body: form });
      const data = await response.json();
      if (!response.ok) {
        const missingCategory = action === "category" && response.status === 404;
        if ((response.status === 409 || missingCategory) && data.catalog) {
          setCatalog(data.catalog);
          if (missingCategory) setCategoryChange({
            previous: String(form.get("previous")), name: "", revision: String(form.get("categoryRevision")),
          });
          if (action === "publish") {
            show("overview");
            requestAnimationFrame(() => workspace.current?.focus());
          }
        }
        setFailure({ action, message: data.error || "Не удалось сохранить изменения. Повторите попытку." });
        return false;
      }
      if (action === "settings") infoBase.setDirty(false);
      if (action === "appearance") designBase.setDirty(false);
      if (action === "category" && form.get("previous")) {
        const name = String(form.get("name")).trim();
        const revision = String(form.get("categoryRevision"));
        const previous = categoryRefs.find(entry => entry.revision === revision);
        const next = (data as Catalog).categoryRefs.find(entry => entry.id === previous?.id && entry.name === name);
        setCategoryChange({ previous: String(form.get("previous")), name, revision, next });
      }
      setCatalog(action === "moveCategory" ? data.catalog : data);
      router.refresh();
      return action === "moveCategory" ? { movedTo: data.movedTo, movedCount: data.movedCount } : true;
    } catch {
      setFailure({ action, message: action === "moveCategory"
        ? "Не удалось подтвердить перенос. Отметки сохранены. Проверьте соединение и повторите попытку для сверки."
        : "Изменения не сохранены. Проверьте соединение и повторите попытку." });
      return false;
    } finally {
      running.current = false;
      setPending(undefined);
    }
  }

  const send: Send = async (...args) => Boolean(await submit(...args));

  async function moveItems(input: CategoryMove) {
    const form = new FormData();
    form.set("move", JSON.stringify(input));
    const result = await submit("moveCategory", form);
    return typeof result === "object" ? result : undefined;
  }

  function show(next: Section) {
    setPanel(undefined);
    if (next === section) {
      if (panel) requestAnimationFrame(() => workspace.current?.focus({ preventScroll: true }));
      window.scrollTo(0, 0);
      return;
    }
    setPublication("");
    setCopy(undefined);
    setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
    setSection(next);
  }

  async function publish() {
    if (busy || blocker) return;
    setPublication("");
    setCopy(undefined);
    if (await send("publish", undefined, "", !published)) {
      show("overview");
      setPublication(published ? "Витрина скрыта." : "Витрина опубликована.");
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + path);
      setCopy({ message: "Ссылка скопирована." });
    } catch {
      setCopy({ message: "Выделите адрес и скопируйте его вручную.", manual: window.location.origin + path });
    }
  }

  const clearError = () => setFailure(undefined);
  const errorFor = (...actions: Action[]) => failure && actions.includes(failure.action) ? failure.message : undefined;

  function requestPublication() {
    clearError();
    setPanel("publish");
  }

  const continuePublication = !published && active.length && !editing ? requestPublication : undefined;
  const metricLabel = (key: Mode) => key === "live" && !published ? "Готовы" : metrics[key].title;

  function filter(key: Mode) {
    setMode(key);
    setQuery("");
    setResetKey(value => value + 1);
    requestAnimationFrame(() => document.getElementById("seller-products")?.scrollIntoView({ block: "start" }));
  }

  function fromCategory(request?: CategoryRequest) {
    if (busy) return;
    if (!editing && request) {
      clearError();
      setMode("all");
      setQuery("");
      setCategoryRequest(request);
    }
    show("inventory");
  }

  const copyResult = copy?.manual ? <label className={styles.manual}>
    <span role="status">{copy.message}</span>
    <input className="control" aria-label="Адрес витрины" readOnly value={copy.manual}
      onFocus={event => event.currentTarget.select()} />
  </label> : <Feedback success={copy?.message} />;

  function hero(addProduct: ReactNode) {
    return <section className={styles.hero} aria-label="Обзор магазина">
      <div className={styles.intro}>
        <div>
          <h1 className={styles.heading} id="seller-overview" tabIndex={-1}>Обзор магазина</h1>
          <div className={styles.address}>
            <button type="button" className={styles.status} data-live={published} aria-haspopup="dialog"
              onClick={requestPublication} disabled={busy}>
              {published ? "Витрина открыта" : "Витрина скрыта"}
              <Icon name="down" size={16} />
            </button>
            <button type="button" onClick={copyLink} title="Скопировать адрес" aria-label={`Скопировать адрес витрины ${path}`}>
              <span>{path}</span><Icon name="copy" size={16} />
            </button>
          </div>
        </div>
        {published && <div className={styles.manage}>
          <a className="primary-button" href={path} target="_blank" rel="noopener" aria-label="Открыть витрину">
            Открыть витрину <Icon name="external" size={17} />
          </a>
          <button type="button" className="secondary-button" disabled={busy} onClick={requestPublication}>Скрыть витрину</button>
        </div>}
      </div>
      {!items.length ? <div className={styles.setup}>
        <div className={styles.step}>
          <span className={styles.stepIcon}><Icon name="products" size={24} /></span>
          <div>
            <h2>Добавьте первый товар</h2>
            <p>Понадобятся фото, название, цена и категория. Для публикации выберите «Показывать на витрине».</p>
          </div>
          {addProduct}
        </div>
        <div className={styles.step}>
          <span className={styles.stepIcon}><Icon name="brush" /></span>
          <div><h3>Оформление</h3><p>Выберите цвета и вид карточек, добавьте объявление или обложку.</p></div>
          <button className="secondary-button" type="button" onClick={() => show("design")}>Оформить витрину</button>
        </div>
        <div className={styles.step}>
          <span className={styles.stepIcon}><Icon name="phone" /></span>
          <div><h3>Заказы</h3><p>{contacts ? "Контакты для заказов добавлены." : "Укажите WhatsApp или Telegram для связи с покупателями."}</p></div>
          <button className="secondary-button" type="button" onClick={() => show("settings")}>
            {contacts ? "Проверить контакты" : "Добавить контакты"}
          </button>
        </div>
      </div> : <>
        {!published && <div className={styles.prompt}>
          <div>
            <h2>{active.length ? "Витрину можно открыть" : "Подготовьте товар к показу"}</h2>
            <p>{!active.length ? "В карточке товара включите «Показывать на витрине»."
              : contacts ? "Проверьте оформление и опубликуйте магазин, чтобы поделиться ссылкой."
              : "Без контактов покупатель сможет только скопировать заказ."}</p>
          </div>
          <div className={styles.manage}>
            {!contacts && <button className="secondary-button" type="button" disabled={busy} onClick={() => show("settings")}>Добавить контакты</button>}
            <button className="secondary-button" type="button" disabled={busy} onClick={() => show("design")}>Оформить витрину</button>
            {active.length > 0 && <button className="primary-button" type="button" disabled={busy} onClick={requestPublication}>
              Опубликовать витрину
            </button>}
          </div>
        </div>}
        {published && !contacts && <div className={styles.prompt}>
          <p>Сейчас покупатели могут только скопировать заказ.</p>
          <button type="button" className="secondary-button" onClick={() => show("settings")}>Добавить контакты</button>
        </div>}
        <div className={styles.statsRow}>
          <div className={styles.stats}>
            {widgets.map(key => <button key={key} type="button" className={styles.stat} disabled={busy}
              onClick={() => filter(key)}>
              <strong>{items.filter(item => matches(item, key)).length}</strong>
              <span>{metricLabel(key)}</span>
              <Icon name="arrow" size={16} />
            </button>)}
          </div>
          <button type="button" className={`icon-button ${styles.configure}`} aria-label="Виджеты обзора"
            title="Настроить виджеты" disabled={busy} onClick={() => setPanel("widgets")}>
            <Icon name="settings" size={19} />
          </button>
        </div>
      </>}
    </section>;
  }

  return <div ref={shell} className={styles.dashboard}>
    <div className={styles.layout} data-collapsed={collapsed} data-section={current} data-editing={listing && editing}>
      <a className={styles.skip} href="#seller-main">К содержимому</a>
      <header className={styles.top} data-seller-header>
        <div className={styles.topInner}>
          <button type="button" className={styles.brand} aria-label="Harzha, обзор" data-nav-target="overview"
            disabled={busy || editing} onClick={() => show("overview")}><HarzhaLogo /></button>
          <div className={styles.location}>
            {location.group && <><span>{location.group}</span><Icon name="down" size={16} /></>}
            <span>{location.title}</span>
            {listing && editing && <><Icon name="down" size={16} /><span>Редактор</span></>}
          </div>
          <div className={styles.tools}>
            <ThemeToggle />
            {section !== "overview" && !editing && (published ?
              <a className={`secondary-button ${styles.open}`} href={path} target="_blank" rel="noopener">
                Открыть витрину <Icon name="external" size={18} />
              </a> : active.length > 0 && <button type="button" className={`primary-button ${styles.open}`}
                disabled={busy} onClick={requestPublication}>Опубликовать витрину</button>)}
            <button type="button" className={`icon-button ${styles.alert}`} data-badge={!!alerts.length} data-nav-target="alerts"
              aria-label="Уведомления" title="Уведомления" disabled={busy} onClick={() => setPanel("alerts")}>
              <Icon name="bell" size={20} />
            </button>
            <button type="button" className={styles.account} data-nav-target="profile"
              aria-label={`Профиль магазина @${owner}`} aria-haspopup="dialog"
              title="Профиль магазина" disabled={busy} onClick={() => setPanel("profile")}>
              <span className={styles.avatar} aria-hidden="true">
                {appearance.logo ? <ShopLogo name={owner} src={appearance.logo} /> : <Icon name="shop" size={20} />}
              </span>
              <span>@{owner}</span>
            </button>
          </div>
        </div>
      </header>
      <SellerNavigation section={current} unsaved={unsavedSections} busy={busy} editing={editing}
        count={items.length} alerts={alerts.length} owner={owner} logo={appearance.logo}
        collapsed={collapsed} toggle={toggle} show={show} open={next => {
          if (next === "publish") requestPublication();
          else setPanel(next);
        }} />
      <main id="seller-main" className={styles.workspace} ref={workspace} tabIndex={-1}
        aria-label={listing && editing ? "Редактор товара" : location.title}>
        {!panel && <>
          <Feedback error={errorFor("publish")} success={publication} />
          {copyResult}
        </>}
        {section !== "overview" && !listing && <h1 className={styles.heading}>{sections[section].title}</h1>}
        <div className={styles.products} hidden={!listing}>
          {section === "inventory" && continuePublication && <button className={`secondary-button ${styles.nextStep}`}
            type="button" disabled={busy} onClick={requestPublication}>К публикации <Icon name="arrow" size={16} /></button>}
          <Inventory items={items} categories={categories} categoryRefs={categoryRefs} categoryChange={categoryChange}
            categoryRequest={categoryRequest} published={published}
            moveItems={moveItems} categoryOrderRevision={revisions.categoryOrder}
            moveError={errorFor("moveCategory")} onMoveDirty={setMoveDirty}
            error={errorFor("save", "archive", "delete", "draft", "stock", "duplicate")}
            busy={busy} send={send} clearError={clearError} hero={section === "overview" ? hero : undefined}
            searchRef={search} query={query} setQuery={setQuery} mode={mode} setMode={setMode} selection={selection}
            onEditing={setEditing} onProductDirty={setProductDirty} resetKey={resetKey} />
        </div>
        {visited.includes("categories") && <div hidden={section !== "categories"}>
          <Categories active={section === "categories"} categories={categoryRefs} editingProduct={editing}
            orderIds={categoryOrderIds} orderRevision={revisions.categoryOrder} published={published}
            savingOrder={pending === "categoryOrder"} orderError={errorFor("categoryOrder")}
            openProducts={fromCategory} items={items} send={send} busy={busy} saving={pending === "category"}
            error={errorFor("category")} clearError={clearError} setDirty={setCategoryDirty} />
        </div>}
        {visited.includes("design") && <div hidden={section !== "design"}>
          <Designer active={section === "design"} owner={owner} products={active} categoryOrder={categoryOrder}
            settings={settings} send={send} busy={busy}
            {...designBase} published={published} afterSave={continuePublication}
            saving={pending === "appearance"} error={errorFor("appearance")} clearError={clearError} />
        </div>}
        {visited.includes("settings") && <div hidden={section !== "settings"}>
          <Settings active={section === "settings"} send={send} busy={busy} saving={pending === "settings"}
            {...infoBase} published={published} afterSave={continuePublication}
            error={errorFor("settings")} clearError={clearError} />
        </div>}
      </main>
    </div>
    {panel && <DashboardDialog panel={panel} owner={owner} close={() => setPanel(undefined)} busy={busy}>
      {panel === "profile" && <>
        <p>Instagram · @{owner}</p>
        <a href="/">Главная Harzha</a>
        <button onClick={() => show("settings")}><Icon name="settings" />Настройки магазина</button>
        <button onClick={() => show("design")}><Icon name="brush" />Конструктор витрины</button>
        {published && <a href={path} target="_blank" rel="noopener">Открыть витрину <Icon name="external" size={18} /></a>}
        <button onClick={requestPublication}><Icon name="eye" />Видимость витрины</button>
        <button onClick={copyLink}><Icon name="copy" />Скопировать адрес</button>
        {copyResult}
        <button onClick={() => setPanel("widgets")}><Icon name="gear" />Виджеты обзора</button>
        <button onClick={() => setPanel("help")}><Icon name="help" />Подсказки</button>
        <form action={logout} onSubmit={event => {
          if (unsaved && !window.confirm("Выйти из кабинета? Несохранённые изменения пропадут.")) event.preventDefault();
        }}><button type="submit" aria-label="Выйти из кабинета"><Icon name="logout" />Выйти из кабинета</button></form>
      </>}
      {panel === "publish" && <ShopVisibility published={published} path={path} activeCount={active.length}
        total={items.length} draftCount={items.filter(item => matches(item, "draft")).length}
        settings={settings} blocker={blocker} show={show} publish={publish}
        busy={busy} error={errorFor("publish")} copyLink={copyLink} copyResult={copyResult} />}
      {panel === "alerts" && <>
        {!alerts.length && <p>Все доступные товары отмечены в наличии. Здесь появятся товары, которые закончились.</p>}
        {editing && !!alerts.length && <p>Завершите редактирование, чтобы перейти к другому товару.</p>}
        {alerts.map(item => <button key={item.id} disabled={editing} onClick={() => {
          show("inventory");
          setMode("all");
          setQuery("");
          setSelection({ id: item.id });
        }}><Icon name="alert" />{item.title} · нет в наличии</button>)}
      </>}
      {panel === "help" && <>
        <p>Для новой категории достаточно названия. Цену, фото и варианты добавьте в карточке товара.</p>
        <p>Характеристики описывают товар. Если нужен выбор, добавьте только те сочетания, которые у него бывают, например вес и помол кофе.</p>
        <p>Включите «Показывать на витрине» для готовых товаров. Затем проверьте оформление, контакты и видимость магазина.</p>
        <button type="button" onClick={requestPublication}><Icon name="eye" />Видимость витрины</button>
        <button type="button" onClick={() => setPanel("widgets")}><Icon name="gear" />Виджеты обзора</button>
      </>}
      {panel === "widgets" && <WidgetForm chosen={widgets} label={metricLabel} apply={next => {
        setWidgets(next);
        if (!editing) show("overview");
        else setPanel(undefined);
      }} />}
    </DashboardDialog>}
  </div>;
}
