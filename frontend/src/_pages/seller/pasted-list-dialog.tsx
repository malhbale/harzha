import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CatalogDialog } from "./product-detail";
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

function revealInvalidLine(field: HTMLTextAreaElement, line: number) {
  const start = field.value.split("\n").slice(0, line - 1).reduce((size, value) => size + value.length + 1, 0);
  field.setSelectionRange(start, start);
  // Moving the caret does not scroll the textarea in all browsers. The same
  // text can wrap very differently with a large font or a narrow keyboard.
  const measure = field.cloneNode(false) as HTMLTextAreaElement;
  measure.removeAttribute("id");
  measure.setAttribute("aria-hidden", "true");
  measure.tabIndex = -1;
  measure.value = field.value.slice(0, start);
  Object.assign(measure.style, {
    position: "absolute", visibility: "hidden", overflow: "hidden",
    border: 0, width: field.clientWidth + "px", minHeight: 0, height: 0,
  });
  field.after(measure);
  const height = measure.scrollHeight;
  measure.remove();
  field.scrollTop = Math.max(0, height - field.clientHeight / 2);
}

type ListResult<Row> = { rows: Row[] } | { error: string; line?: number };

export function PastedListDialog<Row>({ title, action, label, instructions, example, settings, help, preview,
  read, apply, close, onDirty }: {
  title: string;
  action: string;
  label: string;
  instructions: string;
  example: string;
  settings?: ReactNode;
  help: (rows?: Row[]) => ReactNode;
  preview: (rows: Row[]) => ReactNode;
  read: (text: string) => ListResult<Row>;
  apply: (rows: Row[]) => void;
  close: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<{ message: string; line?: number }>();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const id = useId();
  const formatId = `${id}-format`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const result = read(text);
  const rows = "rows" in result ? result.rows : undefined;
  useLayoutEffect(() => () => onDirty(false), [onDirty]);

  useLayoutEffect(() => {
    const dialog = textarea.current?.closest("dialog");
    // The preview may mount its rows lazily. Reveal the summary and actions
    // together when they fit, without moving focus or scrolling the page.
    function revealPreview(event: Event) {
      const details = event.target;
      if (!(details instanceof HTMLDetailsElement) || !details.open) return;
      requestAnimationFrame(() => {
        if (details.open && details.isConnected) revealDialogControl(details, actions.current);
      });
    }
    dialog?.addEventListener("toggle", revealPreview, true);
    return () => dialog?.removeEventListener("toggle", revealPreview, true);
  }, []);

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
  }, [confirmDiscard]);

  useLayoutEffect(() => {
    const field = textarea.current;
    if (!field || !error || confirmDiscard) return;
    field.focus({ preventScroll: true });
    if (error.line) revealInvalidLine(field, error.line);
    revealDialogControl(field, errorMessage.current);
  }, [error, confirmDiscard]);

  function requestClose() {
    if (confirmDiscard) setConfirmDiscard(false);
    else if (text.trim()) setConfirmDiscard(true);
    else close();
  }

  function applyList() {
    if ("error" in result) setError({ message: result.error, line: result.line });
    else apply(result.rows);
  }

  return <CatalogDialog title={confirmDiscard ? "Удалить введённый список?" : title}
    close={requestClose} className={styles.batchDialog}>
    {confirmDiscard && <>
      <p>Введённые строки ещё не добавлены в товар.</p>
      <div className={`${styles.actions} ${styles.dialogActions}`}>
        <button ref={keepEditing} type="button" className="secondary-button" onClick={requestClose}>Продолжить ввод</button>
        <button type="button" className="primary-button" onClick={close}>Удалить список</button>
      </div>
    </>}
    <div className={styles.section} hidden={confirmDiscard} onChange={event => {
      // Only applying rows should mark the containing product form as changed.
      event.stopPropagation();
      if (error) setError(undefined);
    }}>
      {settings}
      <div className={styles.field}>
        <label htmlFor={id}>{label}</label>
        <p id={formatId} className={styles.hint}>{instructions}</p>
        <p className={styles.batchFormat} id={hintId}>{example}</p>
        <textarea id={id} ref={textarea} className="control" rows={4} value={text} spellCheck={false} aria-invalid={!!error || undefined}
          aria-describedby={`${formatId} ${hintId} ${id}-help${error ? ` ${errorId}` : ""}`} onChange={event => {
            const value = event.target.value;
            setText(value);
            onDirty(!!value.trim());
          }} />
        {error && <p className={styles.error} id={errorId} ref={errorMessage} role="alert">{error.message}</p>}
        <div className={styles.batchHelp} id={`${id}-help`}>{help(rows)}</div>
      </div>
      {rows && preview(rows)}
      <div className={styles.actions} ref={actions}>
        <button type="button" className="primary-button" onClick={applyList}>{action}</button>
        <button type="button" className="secondary-button" onClick={requestClose}>Отмена</button>
      </div>
    </div>
  </CatalogDialog>;
}
