"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Listing } from "@/entities/seller";
import type { Appearance, ShopSettings } from "@/shared/model/appearance";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { ShopLogo } from "@/widgets/storefront";
import { logout } from "./actions";
import { Categories } from "./categories";
import { Designer } from "./designer";
import { Inventory } from "./inventory";
import { Settings } from "./settings";
import { matches, metrics, type Mode } from "./metrics";
import { DashboardDialog, WidgetForm, useWidgets, type Panel } from "./dashboard-dialog";
import styles from "./overview.module.css";

type Catalog = {
  items: Listing[];
  published: boolean;
  appearance: Appearance;
  categories: string[];
  settings: ShopSettings;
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

export function Dashboard({ owner, initial }: { owner: string; initial: Catalog }) {
  const [{ items, published, appearance, categories, settings }, setCatalog] = useState(initial);
  const [section, setSection] = useState<Section>("overview");
  const [visited, setVisited] = useState<Section[]>([]);
  const [panel, setPanel] = useState<Panel>();
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<Mode>("all");
  const [selection, setSelection] = useState<{ id: string }>();
  const [resetKey, setResetKey] = useState(0);
  const [widgets, setWidgets] = useWidgets(owner);
  const search = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Action>();
  const [failure, setFailure] = useState<{ action: Action; message: string }>();
  const [publication, setPublication] = useState("");
  const [copy, setCopy] = useState<{ message: string; error?: boolean }>();
  const [dirty, setDirty] = useState(false);
  const [productDirty, setProductDirty] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const unsaved = dirty || productDirty || settingsDirty;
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
          document.querySelector("dialog[open]") || search.current?.disabled) return;
      event.preventDefault();
      if (!listing) {
        show("inventory");
        requestAnimationFrame(() => search.current?.focus());
      } else search.current?.focus();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [listing, section]);

  useEffect(() => {
    if (!copy && !publication) return;
    const timeout = window.setTimeout(() => { setCopy(undefined); setPublication(""); }, 3500);
    return () => window.clearTimeout(timeout);
  }, [copy, publication]);

  const send: Send = async (action, form = new FormData(), id = "", on = false) => {
    if (running.current) return false;
    running.current = true;
    setPending(action);
    setFailure(undefined);
    form.set("action", action);
    form.set("id", id);
    form.set("on", String(on));
    try {
      const response = await fetch("/api/catalog", { method: "POST", headers: { "x-harzha": "catalog" }, body: form });
      const data = await response.json();
      if (!response.ok) {
        setFailure({ action, message: data.error || "Не удалось сохранить изменения. Повторите попытку." });
        return false;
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
    if (next === "overview" || next === "inventory") {
      setQuery("");
      setMode("all");
      setResetKey(key => key + 1);
      setSelection(undefined);
      if (next === section) window.scrollTo(0, 0);
    }
    if (next === section) return;
    setPublication("");
    setCopy(undefined);
    setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
    setSection(next);
  }

  async function publish() {
    setPublication("");
    setCopy(undefined);
    if (!published && dirty) {
      setFailure({ action: "publish", message: "Сохраните или отмените изменения в конструкторе перед публикацией." });
      return;
    }
    if (!published && !active.length) {
      setFailure({ action: "publish", message: "Добавьте хотя бы один товар, готовый к показу на витрине." });
      return;
    }
    if (await send("publish", undefined, "", !published)) {
      setPanel(undefined);
      setPublication(published ? "Витрина скрыта." : "Витрина опубликована.");
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + path);
      setCopy({ message: "Ссылка скопирована." });
    } catch {
      setCopy({ message: "Не удалось скопировать ссылку.", error: true });
    }
  }

  const clearError = () => setFailure(undefined);
  const errorFor = (...actions: Action[]) => failure && actions.includes(failure.action) ? failure.message : undefined;

  const publicationAction = published ? "Скрыть витрину" : "Опубликовать витрину";
  const metricLabel = (key: Mode) => key === "live" && !published ? "Готовы" : metrics[key].title;

  function filter(key: Mode) {
    setMode(key);
    setQuery("");
    setResetKey(value => value + 1);
    requestAnimationFrame(() => document.getElementById("seller-products")?.scrollIntoView({ block: "nearest" }));
  }

  const hero = <section className={styles.hero} aria-label="Обзор магазина">
    <div className={styles.heroCopy}>
      <h1>Обзор магазина</h1>
      <div className={styles.tagline}>
        <span className={styles.status} data-live={published}>{published ? "Витрина открыта" : "Витрина скрыта"}</span>
        {published && <a className={styles.storeLink} href={path} target="_blank" rel="noopener">
          Открыть витрину <Icon name="external" size={16} />
        </a>}
        <button type="button" onClick={copyLink} title="Скопировать адрес" aria-label={`Скопировать адрес витрины ${path}`}>
          <span>{path}</span><Icon name="copy" size={15} />
        </button>
      </div>
      {items.length > 0 && !published && <div className={styles.nextStep}>
        {active.length ? <>
          <button type="button" className="option" disabled={busy} onClick={() => show("design")}>
            <Icon name="design" size={18} /> Оформить витрину
          </button>
          <button type="button" className="primary-button" disabled={busy || editing} onClick={() => setPanel("publish")}>
            Опубликовать витрину <Icon name="arrow" size={18} />
          </button>
        </> : <p>Откройте товар и включите «Показывать на витрине», чтобы подготовить его к публикации.</p>}
      </div>}
      {items.length ? <div className={styles.stats}>
        {widgets.map(key => <button key={key} type="button" className={styles.stat} disabled={busy} onClick={() => filter(key)}>
          <span className={styles.row}><span className={styles.round}><Icon name={metrics[key].icon} size={17} /></span>
            <Icon name="arrow" size={16} /></span>
          <span className={styles.count}><strong>{items.filter(item => matches(item, key)).length}</strong>
            <small>{metricLabel(key)}</small></span>
        </button>)}
      </div> : <div className={styles.start}>
        <h2>Начните с первого товара</h2>
        <p>Добавьте фото, название, цену и категорию. Чтобы подготовить товар к публикации, выберите «Показывать на витрине».</p>
        <p>Магазин останется скрытым, пока вы его не опубликуете.</p>
      </div>}
    </div>
  </section>;

  return <div className={styles.dashboard}>
    <header className={styles.top}>
      <button type="button" className={styles.brand} aria-label="Harzha, обзор" disabled={busy || editing} onClick={() => show("overview")}>
        <span className={styles.mark}><svg viewBox="0 0 24 24" width="26" height="26" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M5 6v13m14-14v13M5 13l14-4M10 4v5m4 6v5" /></svg></span>
        <span>harzha<b>.</b></span>
      </button>
      <label className={`control ${styles.search}`} hidden={!listing || editing || !items.length}>
        <Icon name="search" size={20} />
        <input ref={search} type="search" value={query} disabled={busy || editing} maxLength={100}
          placeholder="Поиск по товарам" aria-label="Поиск по товарам" onChange={event => {
            if (!listing) show("inventory");
            setQuery(event.target.value);
          }} />
        <kbd>⌘ K</kbd>
      </label>
      <div className={styles.tools}>
        {published
          ? <a className={styles.open} href={path} target="_blank" rel="noopener" aria-label="Открыть витрину" title="Открыть витрину">
            <Icon name="external" size={20} /><span>Открыть витрину</span>
          </a>
          : section !== "overview" || !active.length ? <button type="button" className={styles.open} disabled={busy || editing} aria-label={publicationAction} title={publicationAction}
            onClick={() => setPanel("publish")}><Icon name="shop" size={20} /><span>Опубликовать</span></button> : null}
        <ThemeToggle />
        <button type="button" className={styles.alert} data-badge={!!alerts.length} aria-label="Уведомления"
          title="Уведомления" disabled={busy} onClick={() => setPanel("alerts")}><Icon name="bell" size={20} /></button>
      </div>
      <button type="button" className={styles.account} aria-label="Профиль магазина" title="Профиль магазина"
        disabled={busy} onClick={() => setPanel("profile")}>
        <span className={styles.avatar} aria-hidden="true"><ShopLogo name={owner} src={appearance.logo} /></span>
        <span><b>{owner.replace(/[._]+/g, " ").trim() || owner}</b><small>@{owner}</small></span>
        <Icon name="down" size={16} />
      </button>
    </header>
    <div className={styles.layout}>
      <nav className={styles.rail} aria-label="Разделы кабинета">
        {(Object.keys(sections) as Section[]).map(key => {
          const item = sections[key];
          const selected = listing && editing ? key === "inventory" : section === key;
          return <button key={key} type="button" aria-current={selected ? "page" : undefined}
            aria-label={key === "design" ? `Дизайн — ${item.title}${dirty ? ", есть несохранённые изменения" : ""}` : item.title}
            disabled={busy || (editing && key === "overview")}
            onClick={() => show(key)}>
            <Icon name={item.icon} />
            <span>{key === "design" ? "Дизайн" : item.title}</span>
            {key === "design" && dirty && <span className={styles.unsaved}><span className="sr-only">Есть несохранённые изменения</span></span>}
          </button>;
        })}
        <button type="button" disabled={busy} className={styles.help} aria-label="Подсказки" onClick={() => setPanel("help")}><Icon name="help" />Подсказки</button>
        <button type="button" disabled={busy} className={styles.config} aria-label="Виджеты обзора" onClick={() => setPanel("widgets")}><Icon name="gear" />Виджеты</button>
      </nav>
      <main className={styles.workspace} ref={workspace} tabIndex={-1} aria-label={sections[section].title}>
        {!panel && <Feedback error={errorFor("publish") || (copy?.error ? copy.message : undefined)} success={copy?.message || publication} />}
        {(section !== "overview" || editing) && <h1 className={listing ? "sr-only" : styles.heading}>
          {listing && editing ? "Товары" : sections[section].title}
        </h1>}
        <div className={styles.products} hidden={!listing}>
          <Inventory items={items} categories={categories} published={published} error={errorFor("save", "archive", "delete", "draft", "stock", "duplicate")}
            busy={busy} send={send} clearError={clearError} hero={section === "overview" ? hero : null}
            query={query} setQuery={setQuery} mode={mode} setMode={setMode} selection={selection}
            onEditing={setEditing} onProductDirty={setProductDirty} resetKey={resetKey} />
        </div>
        {visited.includes("categories") && <div hidden={section !== "categories"}>
          <Categories categories={categories} items={items} send={send} busy={busy} saving={pending === "category"}
            error={errorFor("category")} clearError={clearError} />
        </div>}
        {visited.includes("design") && <div hidden={section !== "design"}>
          <Designer owner={owner} products={active} saved={appearance} settings={settings} send={send} busy={busy}
            saving={pending === "appearance"} error={errorFor("appearance")} setDirty={setDirty} clearError={clearError} />
        </div>}
        {visited.includes("settings") && <div hidden={section !== "settings"}>
          <Settings saved={settings} send={send} busy={busy} saving={pending === "settings"} setDirty={setSettingsDirty}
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
        <button disabled={editing} onClick={() => setPanel("publish")}><Icon name="external" />{publicationAction}</button>
        <button onClick={copyLink}><Icon name="copy" />Скопировать адрес</button>
        <Feedback error={copy?.error ? copy.message : undefined} success={copy?.message} />
        <button onClick={() => setPanel("widgets")}><Icon name="gear" />Виджеты обзора</button>
        <button onClick={() => setPanel("help")}><Icon name="help" />Подсказки</button>
        <form action={logout} onSubmit={event => {
          if (unsaved && !window.confirm("Выйти из кабинета? Несохранённые изменения пропадут.")) event.preventDefault();
        }}><button type="submit" aria-label="Выйти из кабинета"><Icon name="logout" />Выйти из кабинета</button></form>
      </>}
      {panel === "publish" && <>
        <p>{published ? "Покупатели перестанут видеть витрину и её товары."
          : !active.length ? "Добавьте хотя бы один товар и включите «Показывать на витрине»."
          : dirty ? "Сохраните или отмените изменения в конструкторе перед публикацией."
          : "Покупателям станут доступны товары, отмеченные для показа на витрине."}</p>
        {!published && !!active.length && !dirty && !contacts && <>
          <p>Для заказа доступно только копирование текста. Чтобы принимать сообщения, добавьте WhatsApp или Telegram.</p>
          <button type="button" onClick={() => show("settings")}>Добавить контакты</button>
        </>}
        <Feedback error={errorFor("publish")} />
        {!published && (!active.length || dirty)
          ? <button onClick={() => show(dirty ? "design" : "inventory")}>{dirty ? "Открыть конструктор" : "Перейти к товарам"}</button>
          : <button className={styles.confirm} disabled={busy} aria-busy={busy} onClick={publish}>
            {busy ? "Сохраняем…" : publicationAction}
          </button>}
      </>}
      {panel === "alerts" && <>
        {!alerts.length && <p>Пока нет уведомлений.</p>}
        {editing && !!alerts.length && <p>Завершите редактирование, чтобы перейти к другому товару.</p>}
        {alerts.map(item => <button key={item.id} disabled={editing} onClick={() => {
          show("inventory");
          setSelection({ id: item.id });
        }}><Icon name="alert" />{item.title} · нет в наличии</button>)}
      </>}
      {panel === "help" && <>
        <p>Добавьте товар, загрузите фото и укажите цену. Черновики видны только вам.</p>
        <p>У готовых товаров включите «Показывать на витрине». Оформите витрину в разделе «Дизайн». Опубликуйте магазин через профиль и скопируйте ссылку для Instagram.</p>
        <p>Нажмите на показатель в обзоре, чтобы отфильтровать товары. Архив находится в разделе «Товары». В уведомлениях собраны товары, которых нет в наличии.</p>
      </>}
      {panel === "widgets" && <WidgetForm chosen={widgets} label={metricLabel} apply={next => {
        setWidgets(next);
        if (!editing) show("overview");
        else setPanel(undefined);
      }} />}
    </DashboardDialog>}
  </div>;
}
