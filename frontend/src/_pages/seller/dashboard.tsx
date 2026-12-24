"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "@fontsource-variable/manrope";
import type { Listing } from "@/entities/seller";
import type { Appearance } from "@/shared/model/appearance";
import { ShopLogo } from "@/widgets/storefront";
import { logout } from "./actions";
import { Designer } from "./designer";
import { Inventory } from "./inventory";
import { Icon } from "./icon";
import styles from "./dashboard.module.css";

type Catalog = { items: Listing[]; published: boolean; appearance: Appearance };
type Action = "publish" | "archive" | "delete" | "save" | "appearance";
export type Send = (action: Action, form?: FormData, id?: string, on?: boolean) => Promise<boolean>;

export function Dashboard({ owner, initial }: { owner: string; initial: Catalog }) {
  const [{ items, published, appearance }, setCatalog] = useState(initial);
  const [design, setDesign] = useState(true);
  const [pending, setPending] = useState<Action>();
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [dirty, setDirty] = useState(false);
  const preview = useRef<HTMLElement>(null);
  const router = useRouter();
  const active = items.filter(item => !item.archived);
  const busy = !!pending;

  const send: Send = async (action, form = new FormData(), id = "", on = false) => {
    if (busy) return false;
    setPending(action);
    setError("");
    form.set("action", action);
    form.set("id", id);
    form.set("on", String(on));
    try {
      const response = await fetch("/api/catalog", { method: "POST", headers: { "x-harzha": "catalog" }, body: form });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error);
        return false;
      }
      setCatalog(data);
      router.refresh();
      return true;
    } catch {
      setError("Изменения не сохранены. Проверьте соединение и повторите.");
      return false;
    } finally {
      setPending(undefined);
    }
  };

  function switchTab(next: boolean) {
    setDesign(next);
    setError("");
    window.scrollTo(0, 0);
  }

  function publish() {
    if (!published && dirty) {
      setError("Перед публикацией сохраните оформление или отмените изменения в конструкторе.");
    } else if (!published && !active.length) {
      switchTab(false);
      setError("Для публикации добавьте хотя бы один товар в каталог.");
    } else {
      void send("publish", undefined, "", !published);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + "/" + owner);
      setCopyStatus("Ссылка скопирована");
    } catch {
      setCopyStatus("Не удалось скопировать");
    }
    window.setTimeout(() => setCopyStatus(""), 2500);
  }

  return <div className={styles.dashboard}>
    <aside className={styles.sidebar}>
      <Link href="/" className="harzha-logo">harzha.</Link>
      <div className={styles.account}>
        <div className={styles.avatar}><ShopLogo name={owner} src={appearance.logo} /></div>
        <div>
          <strong>{owner}</strong>
          <span className={styles.status} data-live={published}>{published ? "Опубликовано" : "Черновик"}</span>
        </div>
      </div>
      <nav aria-label="Кабинет продавца">
        <button aria-current={design ? "page" : undefined} disabled={busy} onClick={() => switchTab(true)}>
          <Icon name="design" size={20} /> Конструктор
          {dirty && <span className={styles.dot} title="Есть несохранённые изменения" />}
        </button>
        <button aria-current={!design ? "page" : undefined} disabled={busy} onClick={() => switchTab(false)}>
          <Icon name="products" size={20} /> Товары <span className={styles.count}>{active.length}</span>
        </button>
      </nav>
      <form action={logout}>
        <button aria-label="Выйти" disabled={busy}><Icon name="logout" /><span>Выйти</span></button>
      </form>
    </aside>
    <main className={styles.workspace}>
      <div className={styles.content}>
        <header className={styles.heading}>
          <h1>{design ? "Конструктор" : "Товары"}</h1>
          {design && <button className={styles.jump} onClick={() => preview.current?.scrollIntoView()}>
            Предпросмотр ↓
          </button>}
          <div className={styles.actions}>
            {published && <button className={styles.copy} aria-label="Копировать ссылку" title="Копировать ссылку" onClick={copyLink}><Icon name="copy" /></button>}
            <a href={"/" + owner} target="_blank" rel="noopener">Открыть витрину <Icon name="arrow" size={16} /></a>
            <button disabled={busy} className={styles.publish} onClick={publish}>
              {pending === "publish" ? "Подождите…" : published ? "Скрыть витрину" : "Опубликовать"}
            </button>
          </div>
        </header>
        {copyStatus && <p className={styles.toast} role="status">{copyStatus}</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div hidden={!design}>
          <Designer preview={preview} owner={owner} products={active} saved={appearance} send={send} busy={busy}
            saving={pending === "appearance"} dirty={dirty} setDirty={setDirty} clearError={() => setError("")} />
        </div>
        <div hidden={design}>
          <Inventory items={items} busy={busy} send={send} clearError={() => setError("")} />
        </div>
      </div>
    </main>
  </div>;
}
