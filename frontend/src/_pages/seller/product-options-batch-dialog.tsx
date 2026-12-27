import { useId, useLayoutEffect, useRef, useState } from "react";
import { CatalogDialog } from "./product-detail";
import { batchCapacity, readVariantList } from "./product-options-batch";
import type { OptionsDraft } from "./product-options-model";
import styles from "./product-options.module.css";

function revealDialogControl(field: HTMLElement, message: HTMLElement | null) {
  const dialog = field.closest("dialog");
  if (!dialog) return;

  const viewport = window.visualViewport;
  const viewportTop = viewport?.offsetTop ?? 0;
  const dialogTop = dialog.getBoundingClientRect().top + dialog.clientTop;
  const top = Math.max(dialogTop, viewportTop) + 8;
  const bottom = Math.min(dialogTop + dialog.clientHeight, viewportTop + (viewport?.height ?? innerHeight)) - 8;
  if (bottom <= top) return;

  const bounds = field.getBoundingClientRect();
  const end = message?.getBoundingClientRect().bottom ?? bounds.bottom;
  const shift = bounds.top < top || end - bounds.top > bottom - top
    ? bounds.top - top
    : Math.max(0, end - bottom);
  if (shift) dialog.scrollBy({ top: shift, behavior: "instant" });
}

export function VariantListDialog({ draft, close, add }: {
  draft: OptionsDraft;
  close: () => void;
  add: (values: string[][]) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<{ message: string }>();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const id = useId();
  const formatId = `${id}-format`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const multiple = draft.options.length > 1;
  const columns = draft.options.map(({ name, unit }) => unit.trim() ? `${name.trim()} (${unit.trim()})` : name.trim()).join(" → ");

  useLayoutEffect(() => {
    const field = confirmDiscard ? keepEditing.current : textarea.current;
    if (!field) return;
    function reveal() {
      if (field && document.activeElement === field) revealDialogControl(field, errorMessage.current);
    }
    field.focus({ preventScroll: true });
    reveal();
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", reveal);
    return () => viewport?.removeEventListener("resize", reveal);
  }, [confirmDiscard, error]);

  function requestClose() {
    if (confirmDiscard) setConfirmDiscard(false);
    else if (text.trim()) setConfirmDiscard(true);
    else close();
  }

  function applyList() {
    const result = readVariantList(text, draft);
    if ("error" in result) setError({ message: result.error });
    else add(result.values);
  }

  return <CatalogDialog title={confirmDiscard ? "Удалить введённый список?" : "Добавить варианты списком"}
    close={requestClose} className={styles.batchDialog}>
    {confirmDiscard ? <>
      <p>Введённые строки ещё не добавлены в товар.</p>
      <div className={`${styles.actions} ${styles.dialogActions}`}>
        <button ref={keepEditing} type="button" className="secondary-button" onClick={requestClose}>Продолжить ввод</button>
        <button type="button" className="primary-button" onClick={close}>Удалить список</button>
      </div>
    </> : <div className={styles.section}>
      <div className={styles.field}>
        <label htmlFor={id}>Значения вариантов</label>
        <p id={formatId} className={styles.hint}>
          {multiple ? "Один вариант на строку, значения через «;»." : "По одному значению на строку."}
        </p>
        <textarea id={id} ref={textarea} className="control" rows={4} value={text} aria-invalid={!!error || undefined}
          aria-describedby={`${formatId} ${hintId}${error ? ` ${errorId}` : ""}`} onChange={event => {
            setText(event.target.value);
            if (error) setError(undefined);
          }} />
        {error && <p className={styles.error} id={errorId} ref={errorMessage} role="alert">{error.message}</p>}
        <div className={styles.batchHelp} id={hintId}>
          <p><strong>{columns}</strong></p>
          <p>Можно вставить {multiple ? "столбцы" : "один столбец"} таблицы без заголовков.</p>
          <p>Осталось мест для вариантов — {batchCapacity(draft)}.</p>
        </div>
      </div>
      <div className={styles.actions}>
        <button type="button" className="primary-button" onClick={applyList}>Добавить варианты</button>
        <button type="button" className="secondary-button" onClick={requestClose}>Отмена</button>
      </div>
    </div>}
  </CatalogDialog>;
}
