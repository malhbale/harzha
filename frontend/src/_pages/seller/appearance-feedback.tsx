import { useEffect, useRef, useState } from "react";
import { Icon } from "@/shared/ui/icon";
import styles from "./dashboard.module.css";

export type AppearanceSaveProps = {
  active: boolean;
  published: boolean;
  revision: string;
  hasConflict: boolean;
  onResolve: (choice: "discard" | "keep") => void;
  afterSave?: () => void;
};

function omitUnchanged<T extends object>(draft: Partial<T>, base: T): Partial<T> {
  const unchanged = (Object.keys(draft) as (keyof T)[]).filter(key => {
    const changed = draft[key];
    const saved = base[key];
    return changed === saved || (Array.isArray(changed) && Array.isArray(saved) && changed.length === saved.length &&
      changed.every((value, index) => value === saved[index]));
  });
  if (!unchanged.length) return draft;
  const next = { ...draft };
  for (const key of unchanged) delete next[key];
  return next;
}

export function useChangedFields<T extends object>(base: T) {
  const [stored, setDraft] = useState<Partial<T>>({});
  const draft = omitUnchanged(stored, base);
  // The base can change after keeping edits. Drop newly redundant fields before
  // they can shadow another saved version.
  if (draft !== stored) setDraft(draft);
  return {
    draft,
    update: (patch: Partial<T>) => setDraft(previous => omitUnchanged({ ...previous, ...patch }, base)),
    reset: () => setDraft({}),
  };
}

export function AppearanceConflict({ heading, active, busy, discard, keep }: {
  heading: string;
  active: boolean;
  busy: boolean;
  discard: () => void;
  keep: () => void;
}) {
  const hint = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!active) return;
    // The dashboard resets its scroll position as the section is activated.
    const frame = requestAnimationFrame(() => {
      const heading = hint.current;
      const panel = heading?.parentElement;
      if (!heading || !panel?.getClientRects().length) return;
      heading.focus({ preventScroll: true });
      const bounds = panel.getBoundingClientRect();
      const viewport = window.visualViewport;
      const offset = viewport?.offsetTop ?? 0;
      const style = getComputedStyle(heading);
      const top = offset + parseFloat(style.scrollMarginBlockStart);
      const bottom = offset + (viewport?.height ?? window.innerHeight) - parseFloat(style.scrollMarginBlockEnd);
      if (bounds.height > bottom - top) {
        window.scrollBy({ top: bounds.top - top, behavior: "instant" });
      } else if (bounds.bottom > bottom) {
        window.scrollBy({ top: bounds.bottom - bottom, behavior: "instant" });
      } else if (bounds.top < top) {
        window.scrollBy({ top: bounds.top - top, behavior: "instant" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return <div className={styles.conflict}>
    <p ref={hint} role="alert" tabIndex={-1} className={styles.conflictTitle}><Icon name="alert" size={18} />{heading}</p>
    <p className={styles.muted}>Загрузите сохранённую версию, чтобы отменить текущие правки, или оставьте их и проверьте перед сохранением.</p>
    <div className={styles.actions}>
      <button type="button" className="secondary-button" disabled={busy} onClick={discard}>Загрузить сохранённое</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={keep}>Оставить мои правки</button>
    </div>
  </div>;
}
