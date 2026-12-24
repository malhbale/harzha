import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/shared/ui/icon";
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

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    closeButton.current?.focus();
  }, [panel, busy]);

  return <dialog ref={ref} className={styles.dialog} aria-labelledby="dashboard-panel"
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
