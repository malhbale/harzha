"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "./icon";
import s from "./sheet.module.css";

export function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = ref.current!;
    const trigger = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [title]);
  return <dialog ref={ref} className={s.sheet} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div>
      <header>
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" aria-label="Закрыть" onClick={onClose}><Icon name="close" /></button>
      </header>
      <div className={s.content} key={title}>{children}</div>
    </div>
  </dialog>;
}
