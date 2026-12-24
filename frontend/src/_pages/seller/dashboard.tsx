"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Listing } from "@/entities/seller";
import type { Appearance, ShopSettings } from "@/shared/model/appearance";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { defaultCover, ShopLogo } from "@/widgets/storefront";
import { logout } from "./actions";
import { Categories } from "./categories";
import { Designer } from "./designer";
import { Inventory } from "./inventory";
import { Settings } from "./settings";
import styles from "./dashboard.module.css";

type Catalog = {
  items: Listing[];
  published: boolean;
  appearance: Appearance;
  categories: string[];
  settings: ShopSettings;
};
type Action = "publish" | "archive" | "delete" | "save" | "appearance" | "category" | "settings";
export type Send = (action: Action, form?: FormData, id?: string, on?: boolean) => Promise<boolean>;

const sections = {
  overview: { title: "Обзор", icon: "home" },
  inventory: { title: "Товары", icon: "products" },
  categories: { title: "Категории", icon: "category" },
  design: { title: "Конструктор", mobileTitle: "Дизайн", icon: "design" },
  settings: { title: "Настройки", icon: "settings" },
} as const;
type Section = keyof typeof sections;

export function Dashboard({ owner, initial }: { owner: string; initial: Catalog }) {
  const [{ items, published, appearance, categories, settings }, setCatalog] = useState(initial);
  const [section, setSection] = useState<Section>("overview");
  const [visited, setVisited] = useState<Section[]>(["overview"]);
  const [pending, setPending] = useState<Action>();
  const [failure, setFailure] = useState<{ action: Action; message: string }>();
  const [publication, setPublication] = useState("");
  const [copy, setCopy] = useState<{ message: string; error?: boolean }>();
  const [dirty, setDirty] = useState(false);
  const running = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastSection = useRef(section);
  const router = useRouter();
  const active = items.filter(item => !item.archived && !item.draft);
  const drafts = items.filter(item => !item.archived && item.draft).length;
  const archived = items.length - active.length - drafts;
  const busy = pending !== undefined;
  const path = "/" + owner;

  useEffect(() => {
    if (lastSection.current === section) return;
    lastSection.current = section;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [section]);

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

  return <div className={styles.dashboard}>
    <aside className={styles.sidebar}>
      <Link href="/" className="harzha-logo">harzha<span>.</span></Link>
      <ThemeToggle />
      <div className={styles.account}>
        <div className={styles.avatar} aria-hidden="true"><ShopLogo name={owner} src={appearance.logo} /></div>
        <div>
          <strong>{owner}</strong>
          <span className={styles.status} data-live={published}>{published ? "Витрина открыта" : "Витрина скрыта"}</span>
        </div>
      </div>
      <nav className={styles.nav} aria-label="Разделы кабинета">
        {(Object.keys(sections) as Section[]).map(key => {
          const item = sections[key];
          return <button key={key} type="button" aria-current={section === key ? "page" : undefined}
            disabled={busy} onClick={() => show(key)}>
            <Icon name={item.icon} size={20} />
            {"mobileTitle" in item
              ? <><span className={styles.desktopLabel}>{item.title}</span><span className={styles.mobileLabel}>{item.mobileTitle}</span></>
              : <span>{item.title}</span>}
            {key === "design" && dirty && <span className={styles.unsaved} title="Есть несохранённые изменения">
              <span className="sr-only">Есть несохранённые изменения</span>
            </span>}
          </button>;
        })}
      </nav>
      <form className={styles.logout} action={logout}>
        <button className="icon-button" disabled={busy} aria-label="Выйти из кабинета" title="Выйти из кабинета">
          <Icon name="logout" size={20} /><span>Выйти</span>
        </button>
      </form>
    </aside>
    <main className={styles.workspace}>
      <header className={styles.heading}>
        <h1 ref={heading} tabIndex={-1}>{sections[section].title}</h1>
      </header>
      <div hidden={section !== "overview"} className={styles.overview}>
        <section className={styles.hero} aria-labelledby="publication-title">
          <div className={styles.heroBody}>
            <p className={styles.status} data-live={published}>
              {published ? "Доступна покупателям" : "Скрыта от покупателей"}
            </p>
            <h2 id="publication-title">Витрина магазина</h2>
            <p className={styles.shopAddress}>{path}</p>
            <div className={styles.actions}>
              {published ? <>
                <a className="primary-button" href={path} target="_blank" rel="noopener">
                  Открыть витрину <Icon name="expand" size={18} />
                </a>
                <button className="secondary-button" type="button" onClick={copyLink}>
                  <Icon name="copy" size={18} /> Скопировать ссылку
                </button>
                <button className={styles.textButton} type="button" disabled={busy} aria-busy={pending === "publish"}
                  onClick={() => void publish()}>
                  {pending === "publish" ? "Скрываем…" : "Скрыть витрину"}
                </button>
              </> : <button className="primary-button" type="button" disabled={busy} aria-busy={pending === "publish"}
                onClick={() => void publish()}>
                {pending === "publish" ? "Публикуем…" : "Опубликовать витрину"}
              </button>}
            </div>
            <Feedback error={errorFor("publish") || (copy?.error ? copy.message : undefined)}
              success={copy?.message || publication} />
          </div>
          <img className={styles.heroImage} src={appearance.cover ?? defaultCover} alt="" />
        </section>
        <section className={styles.catalogCard} aria-labelledby="catalog-title">
          <div className={styles.catalogHeading}>
            <div>
              <h2 id="catalog-title">Каталог</h2>
              {!items.length && <p>Добавьте первый товар, чтобы открыть витрину.</p>}
            </div>
            <button type="button" className="secondary-button" onClick={() => show("inventory")}>
              Перейти к товарам <Icon name="right" size={18} />
            </button>
          </div>
          <dl className={styles.metrics}>
            <div><dt>Готовы к показу</dt><dd>{active.length}</dd></div>
            <div><dt>Черновики</dt><dd>{drafts}</dd></div>
            <div><dt>В архиве</dt><dd>{archived}</dd></div>
          </dl>
        </section>
      </div>
      {visited.includes("inventory") && <div hidden={section !== "inventory"}>
        <Inventory items={items} categories={categories} published={published} error={errorFor("save", "archive", "delete")}
          busy={busy} send={send} clearError={clearError} />
      </div>}
      {visited.includes("categories") && <div hidden={section !== "categories"}>
        <Categories categories={categories} items={items} send={send} busy={busy} saving={pending === "category"}
          error={errorFor("category")} clearError={clearError} />
      </div>}
      {visited.includes("design") && <div hidden={section !== "design"}>
        <Designer owner={owner} products={active} saved={appearance} settings={settings} send={send} busy={busy}
          saving={pending === "appearance"} error={errorFor("appearance")} setDirty={setDirty} clearError={clearError} />
      </div>}
      {visited.includes("settings") && <div hidden={section !== "settings"}>
        <Settings saved={settings} send={send} busy={busy} saving={pending === "settings"}
          error={errorFor("settings")} clearError={clearError} />
      </div>}
    </main>
  </div>;
}
