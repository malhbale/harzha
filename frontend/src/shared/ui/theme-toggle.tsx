"use client";
import { Icon } from "./icon";
import styles from "./theme.module.css";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const dark = root.dataset.mode ? root.dataset.mode === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.mode = dark ? "light" : "dark";
    document.cookie = `harzha-mode=${root.dataset.mode}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }
  return <button type="button" className={`icon-button ${styles.toggle}`} onClick={toggle} title="Сменить тему">
    <span><Icon name="moon" /><span className="sr-only">Включить тёмную тему</span></span>
    <span><Icon name="sun" /><span className="sr-only">Включить светлую тему</span></span>
  </button>;
}
