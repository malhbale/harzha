import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/shared/ui/icon";
import { visibleNavigationTarget } from "./seller-navigation";
import { modes, metrics, type Mode } from "./metrics";
import styles from "./overview.module.css";

const titles = {
  profile: "Профиль магазина",
  widgets: "Виджеты обзора",
  alerts: "Уведомления",
  publish: "Видимость витрины",
  help: "Подсказки",
};

export type Panel = keyof typeof titles;

export function DashboardDialog({ panel, owner, close, busy, children }: {
  panel: Panel; owner: string; close: () => void; busy: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const initialPanel = useRef(panel);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body || document.querySelector("dialog[open]")) return;
        // The tablet drawer closes before this dialog opens. Its physical
        // opener is then the Menu button, which can disappear on rotation.
        const action = document.querySelector(`[data-seller-navigation] [data-nav-target="${initialPanel.current}"]`);
        const target = opener instanceof HTMLButtonElement && !opener.disabled && opener.getClientRects().length
          ? opener : visibleNavigationTarget(opener) ?? visibleNavigationTarget(action) ??
            visibleNavigationTarget(document.querySelector("[data-seller-navigation] [aria-current=page]"));
        if (target?.getClientRects().length) target.focus();
        else document.getElementById("seller-main")?.focus({ preventScroll: true });
      });
    };
  }, []);

  useEffect(() => {
    ref.current?.scrollTo(0, 0);
    closeButton.current?.focus({ preventScroll: true });
  }, [panel, busy]);

  return <dialog ref={ref} className={styles.dialog} aria-labelledby="dashboard-panel"
    onClose={event => {
      if (ref.current === event.currentTarget && !event.currentTarget.open) {
        if (busy) event.currentTarget.showModal();
        else close();
      }
    }}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <div className={styles.dialogTop}>
      <h2 id="dashboard-panel">{panel === "profile" ? owner : titles[panel]}</h2>
      <button ref={closeButton} type="button" aria-label="Закрыть" onClick={close} disabled={busy}><Icon name="close" /></button>
    </div>
    {children}
  </dialog>;
}

export function useWidgets(owner: string) {
  const key = "harzha:widgets:" + owner;
  const [widgets, setWidgets] = useState<Mode[]>(["all", "live", "draft", "out"]);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? "null");
      if (!Array.isArray(stored)) return;
      const selected = modes.filter(mode => stored.includes(mode));
      if (selected.length && selected.length <= 4) setWidgets(selected);
    } catch { /* Storage is optional in private browsing. */ }
  }, [key]);
  function save(next: Mode[]) {
    setWidgets(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Keep this session's selection. */ }
  }
  return [widgets, save] as const;
}

export function WidgetForm({ chosen, label, apply }: {
  chosen: Mode[]; label: (key: Mode) => string; apply: (next: Mode[]) => void;
}) {
  const [selected, setSelected] = useState(chosen);
  return <form className={styles.widgetForm} onSubmit={event => {
    event.preventDefault();
    apply(modes.filter(key => selected.includes(key)));
  }}>
    <p>Выберите до четырёх показателей. Нажмите на виджет, чтобы увидеть подходящие товары.</p>
    {modes.map(key => <label key={key}>
      <Icon name={metrics[key].icon} />{label(key)}
      <input type="checkbox" checked={selected.includes(key)} disabled={selected.length >= 4 && !selected.includes(key)}
        onChange={event => setSelected(event.target.checked ? [...selected, key] : selected.filter(item => item !== key))} />
    </label>)}
    <button className={styles.confirm} type="submit" disabled={!selected.length}>Применить</button>
  </form>;
}
