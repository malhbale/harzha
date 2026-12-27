"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import type { Listing } from "@/entities/seller";
import type { Appearance, ShopSettings } from "@/shared/model/appearance";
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
  settings: ShopSettings;
  revisions: Record<"appearance" | "settings" | "publish", string>;
};
type Action = "draft" | "stock" | "duplicate" | "publish" | "archive" | "delete" | "save" | "appearance" | "category" | "settings";
export type Send = (action: Action, form?: FormData, id?: string, on?: boolean) => Promise<boolean>;

const sections = {
  overview: { title: "Обзор", icon: "home" },
  inventory: { title: "Товары", icon: "products" },
  categories: { title: "Категории", icon: "category" },
  design: { title: "Конструктор витрины", icon: "design" },
  settings: { title: "Настройки", icon: "settings" },
} as const;
type Section = keyof typeof sections;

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
  const [{ items, published, appearance, categories, categoryRefs, settings, revisions }, setCatalog] = useState(initial);
  const [section, setSection] = useState<Section>("overview");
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
  const [pending, setPending] = useState<Action>();
  const [failure, setFailure] = useState<{ action: Action; message: string }>();
  const [publication, setPublication] = useState("");
  const [copy, setCopy] = useState<{ message: string; manual?: string }>();
  const designBase = useEditorBase(appearance, revisions.appearance);
  const infoBase = useEditorBase(settings, revisions.settings);
  const [productDirty, setProductDirty] = useState(false);
  const [categoryDirty, setCategoryDirty] = useState(false);
  const dirty = designBase.dirty;
  const unsaved = dirty || productDirty || infoBase.dirty || categoryDirty;
  useLeaveConfirmation(unsaved);
  const running = useRef(false);
  const workspace = useRef<HTMLElement>(null);
  const lastSection = useRef(section);
  const router = useRouter();
  const active = items.filter(item => matches(item, "live"));
  const alerts = items.filter(item => matches(item, "out"));
  const contacts = !!(settings.whatsappPhone || settings.telegramUsername);
  const listing = section === "overview" || section === "inventory";
  const busy = pending !== undefined;
  const path = "/" + owner;

  useEffect(() => {
    if (lastSection.current === section) return;
    lastSection.current = section;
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
        show("inventory");
        requestAnimationFrame(() => search.current?.focus());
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

  const send: Send = async (action, form = new FormData(), id = "", on = false) => {
    if (running.current) return false;
    running.current = true;
    setPending(action);
    setFailure(undefined);
    form.set("expectedOwner", owner);
    if (action === "appearance") form.set("revision", designBase.revision);
    if (action === "settings") form.set("revision", infoBase.revision);
    if (action === "publish" && on) form.set("revision", revisions.publish);
    form.set("action", action);
    form.set("id", id);
    form.set("on", String(on));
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
      setCatalog(data);
      router.refresh();
      return true;
    } catch {
      setFailure({ action, message: "Изменения не сохранены. Проверьте соединение и повторите попытку." });
      return false;
    } finally {
      running.current = false;
      setPending(undefined);
    }
  };

  function show(next: Section) {
    setPanel(undefined);
    if (next === section) {
      window.scrollTo(0, 0);
      return;
    }
    setPublication("");
    setCopy(undefined);
    setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
    setSection(next);
  }

  async function publish() {
    setPublication("");
    setCopy(undefined);
    if (!published && (dirty || infoBase.dirty)) {
      setFailure({ action: "publish", message: "Сохраните или отмените изменения магазина перед публикацией." });
      return;
    }
    if (!published && !active.length) {
      setFailure({ action: "publish", message: "Добавьте хотя бы один товар, готовый к показу на витрине." });
      return;
    }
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
  const publicationAction = published ? "Скрыть витрину" : "Опубликовать витрину";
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

  const unsavedSections = { overview: false, inventory: productDirty, categories: categoryDirty, design: dirty, settings: infoBase.dirty };
  const publishBlocker = !active.length ? "inventory" : dirty ? "design" : infoBase.dirty ? "settings" : null;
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
            <span className={styles.status} data-live={published}>
              {published ? "Витрина открыта" : "Витрина скрыта"}
            </span>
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
          <span className={styles.stepIcon}><Icon name="design" /></span>
          <div><h3>Оформление</h3><p>Выберите цвета и посмотрите витрину на телефоне.</p></div>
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
        <div className={styles.stats}>
          {widgets.map(key => <button key={key} type="button" className={styles.stat} disabled={busy}
            onClick={() => filter(key)}>
            <strong>{items.filter(item => matches(item, key)).length}</strong>
            <span>{metricLabel(key)}</span>
            <Icon name="arrow" size={16} />
          </button>)}
        </div>
      </>}
    </section>;
  }

  return <div className={styles.dashboard}>
    <header className={styles.top}>
      <div className={styles.topInner}>
        <button type="button" className={styles.brand} aria-label="Harzha, обзор"
          disabled={busy || editing} onClick={() => show("overview")}><HarzhaLogo /></button>
        {listing && !editing && items.length > 0 && <label className={`control ${styles.search}`}>
          <Icon name="search" size={20} />
          <input ref={search} type="search" value={query} disabled={busy} maxLength={100}
            placeholder="Найти товар или артикул" aria-label="Поиск по товарам"
            onChange={event => setQuery(event.target.value)} />
          <kbd>⌘ K</kbd>
        </label>}
        <div className={styles.tools}>
          {section !== "overview" && !editing && (published ?
            <a className={`secondary-button ${styles.open}`} href={path} target="_blank" rel="noopener">
              Открыть витрину <Icon name="external" size={18} />
            </a> : active.length > 0 && <button type="button" className={`primary-button ${styles.open}`}
              disabled={busy} onClick={requestPublication}>Опубликовать витрину</button>)}
          <ThemeToggle />
          <button type="button" className={`icon-button ${styles.alert}`} data-badge={!!alerts.length}
            aria-label="Уведомления" title="Уведомления" disabled={busy} onClick={() => setPanel("alerts")}>
            <Icon name="bell" size={20} />
          </button>
          <button type="button" className={styles.account} aria-label={`Профиль магазина @${owner}`} aria-haspopup="dialog"
            title="Профиль магазина" disabled={busy} onClick={() => setPanel("profile")}>
            <span className={styles.avatar} aria-hidden="true">
              {appearance.logo ? <ShopLogo name={owner} src={appearance.logo} /> : <Icon name="shop" size={20} />}
            </span>
            <span>@{owner}</span>
            <Icon name="down" size={16} />
          </button>
        </div>
      </div>
    </header>
    <div className={styles.layout}>
      <nav className={styles.rail} aria-label="Разделы кабинета">
        {(Object.keys(sections) as Section[]).map(key => {
          const item = sections[key];
          const selected = listing && editing ? key === "inventory" : section === key;
          return <button key={key} type="button" aria-current={selected ? "page" : undefined}
            aria-label={key === "design" ? `Дизайн — ${item.title}` : item.title}
            aria-describedby={unsavedSections[key] ? `changed-${key}` : undefined}
            disabled={busy || (editing && key === "overview")} onClick={() => show(key)}>
            <Icon name={item.icon} size={20} />
            <span>{key === "design" ? "Дизайн" : item.title}</span>
            {unsavedSections[key] && <span className={styles.unsaved}>
              <span id={`changed-${key}`} className="sr-only">Есть несохранённые изменения</span>
            </span>}
          </button>;
        })}
        <button type="button" disabled={busy} className={styles.config} aria-label="Виджеты обзора" onClick={() => setPanel("widgets")}>
          <Icon name="gear" size={20} />Виджеты
        </button>
        <button type="button" disabled={busy} className={styles.help} aria-label="Подсказки" onClick={() => setPanel("help")}>
          <Icon name="help" size={20} />Подсказки
        </button>
      </nav>
      <main className={styles.workspace} ref={workspace} tabIndex={-1} aria-label={sections[section].title}>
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
            error={errorFor("save", "archive", "delete", "draft", "stock", "duplicate")}
            busy={busy} send={send} clearError={clearError} hero={section === "overview" ? hero : undefined}
            query={query} setQuery={setQuery} mode={mode} setMode={setMode} selection={selection}
            onEditing={setEditing} onProductDirty={setProductDirty} resetKey={resetKey} />
        </div>
        {visited.includes("categories") && <div hidden={section !== "categories"}>
          <Categories active={section === "categories"} categories={categoryRefs} editingProduct={editing}
            openProducts={fromCategory} items={items} send={send} busy={busy} saving={pending === "category"}
            error={errorFor("category")} clearError={clearError} setDirty={setCategoryDirty} />
        </div>}
        {visited.includes("design") && <div hidden={section !== "design"}>
          <Designer active={section === "design"} owner={owner} products={active} settings={settings} send={send} busy={busy}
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
        <button onClick={() => show("design")}><Icon name="design" />Конструктор витрины</button>
        {published && <a href={path} target="_blank" rel="noopener">Открыть витрину <Icon name="external" size={18} /></a>}
        <button disabled={editing} onClick={requestPublication}><Icon name="shop" />{publicationAction}</button>
        <button onClick={copyLink}><Icon name="copy" />Скопировать адрес</button>
        {copyResult}
        <button onClick={() => setPanel("widgets")}><Icon name="gear" />Виджеты обзора</button>
        <button onClick={() => setPanel("help")}><Icon name="help" />Подсказки</button>
        <form action={logout} onSubmit={event => {
          if (unsaved && !window.confirm("Выйти из кабинета? Несохранённые изменения пропадут.")) event.preventDefault();
        }}><button type="submit" aria-label="Выйти из кабинета"><Icon name="logout" />Выйти из кабинета</button></form>
      </>}
      {panel === "publish" && <>
        {published ? <p>Покупатели перестанут видеть витрину и её товары. Данные и фотографии сохранятся.</p> :
          publishBlocker ? <p>{publishBlocker === "inventory" ? "Добавьте хотя бы один товар и включите «Показывать на витрине»."
            : publishBlocker === "design" ? "Сохраните или отмените изменения в конструкторе перед публикацией."
            : "Сохраните или отмените изменения в настройках перед публикацией."}</p> :
          <>
            <p>Витрина откроется по адресу <b>{path}</b>.</p>
            <p>Товаров к публикации — {active.length}. Черновики и архив останутся скрытыми.</p>
            {contacts ? <p>Заказы через {[settings.whatsappPhone && "WhatsApp", settings.telegramUsername && "Telegram"].filter(Boolean).join(" и ")}.</p> :
              <>
                <p>Без контактов покупатель сможет только скопировать заказ. Добавьте WhatsApp или Telegram для связи.</p>
                <button type="button" onClick={() => show("settings")}>Добавить контакты</button>
              </>}
          </>}
        <Feedback error={errorFor("publish")} />
        {!published && publishBlocker
          ? <button className={styles.confirm} onClick={() => show(publishBlocker)}>{publishBlocker === "design" ?
            "Открыть конструктор" : publishBlocker === "settings" ? "Открыть настройки" : "Перейти к товарам"}</button>
          : <button className={styles.confirm} aria-disabled={busy} aria-busy={busy} onClick={publish}>
            {busy ? "Сохраняем…" : publicationAction}
          </button>}
      </>}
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
        <p>Добавьте фото, название, цену и категорию. Для разных цен или наличия у одного товара настройте варианты.</p>
        <p>Включите «Показывать на витрине». В «Дизайне» проверьте магазин перед публикацией. Добавьте контакты для заказов в настройках.</p>
        <p>В обзоре нажмите на показатель, чтобы отфильтровать товары. Архив находится в разделе «Товары».</p>
      </>}
      {panel === "widgets" && <WidgetForm chosen={widgets} label={metricLabel} apply={next => {
        setWidgets(next);
        if (!editing) show("overview");
        else setPanel(undefined);
      }} />}
    </DashboardDialog>}
  </div>;
}
