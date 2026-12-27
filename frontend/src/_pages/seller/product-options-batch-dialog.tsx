import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatCompactRubles, parsePrice } from "@/shared/lib/money";
import { propertyValue } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import { CatalogDialog } from "./product-detail";
import {
  appendVariantList, batchCapacity, readVariantList, type VariantListColumns, type VariantListRow,
} from "./product-options-batch";
import { draftValues, MAX_COMBINATIONS, optionValueNames, type OptionsDraft } from "./product-options-model";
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

type PreviewProps = { draft: OptionsDraft; rows: VariantListRow[]; basePrice: string };

function BatchPreview(props: PreviewProps) {
  const [open, setOpen] = useState(false);
  return <details className={styles.batchPreview} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>
      <span>Сверить варианты ({props.rows.length})</span>
      <Icon name="down" size={18} />
    </summary>
    {open && <PreviewRows {...props} />}
  </details>;
}

function PreviewRows({ draft, rows, basePrice }: PreviewProps) {
  // Use the same defaults as the editor, including a partially configured
  // first line. Reading the preview must not consume any real draft keys.
  const { added, variants } = appendVariantList(draft, rows, () => "");
  const names = optionValueNames({ options: draft.options, variants });
  const available = added.filter(row => row.inStock).length;
  return <>
    <p className={styles.hint}>В наличии {available} из {added.length}</p>
    <ol>
      {added.map(row => {
        const fields = draftValues(draft.options, row, names);
        const override = row.price.trim();
        const price = parsePrice(override || basePrice);
        const value = price ? formatCompactRubles(price) + (override ? "" : " · общая") :
          override ? "Проверьте цену" : "Нужна общая цена";
        return <li key={JSON.stringify(row.values)}>
          <strong>{fields.map(field => `${field.name}: ${propertyValue(field)}`).join(" · ")}</strong>
          <span>{value}</span>
          <span data-missing={!row.inStock}>{row.inStock ? "В наличии" : "Нет в наличии"}</span>
        </li>;
      })}
    </ol>
  </>;
}

export function VariantListDialog({ draft, basePrice, close, add }: {
  draft: OptionsDraft;
  basePrice: string;
  close: () => void;
  add: (rows: VariantListRow[]) => void;
}) {
  const [text, setText] = useState("");
  const [columns, setColumns] = useState<VariantListColumns>({ price: false, stock: false });
  const [error, setError] = useState<{ message: string; line?: number }>();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const id = useId();
  const formatId = `${id}-format`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const multiple = draft.options.length > 1 || columns.price || columns.stock;
  const labels = draft.options.map(({ name, unit }) => unit.trim() ? `${name.trim()} (${unit.trim()})` : name.trim());
  if (columns.price) labels.push("Цена, ₽");
  if (columns.stock) labels.push("Наличие");
  const result = useMemo(() => readVariantList(text, draft, columns), [text, draft, columns]);
  const available = batchCapacity(draft);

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
    else add(result.rows);
  }

  function toggle(column: keyof VariantListColumns) {
    setColumns(previous => ({ ...previous, [column]: !previous[column] }));
    setError(undefined);
  }

  return <CatalogDialog title={confirmDiscard ? "Удалить введённый список?" : "Добавить варианты списком"}
    close={requestClose} className={styles.batchDialog}>
    {confirmDiscard && <>
      <p>Введённые строки ещё не добавлены в товар.</p>
      <div className={`${styles.actions} ${styles.dialogActions}`}>
        <button ref={keepEditing} type="button" className="secondary-button" onClick={requestClose}>Продолжить ввод</button>
        <button type="button" className="primary-button" onClick={close}>Удалить список</button>
      </div>
    </>}
    <div className={styles.section} hidden={confirmDiscard}>
      <fieldset className={styles.batchColumns}>
        <legend>Дополнительные столбцы</legend>
        <div className={styles.actions}>
          <label><input type="checkbox" checked={columns.price} onChange={() => toggle("price")} />Цена, ₽</label>
          <label><input type="checkbox" checked={columns.stock} onChange={() => toggle("stock")} />Наличие</label>
        </div>
      </fieldset>
      <div className={styles.field}>
        <label htmlFor={id}>Значения вариантов</label>
        <p id={formatId} className={styles.hint}>
          {multiple ? "Вставьте таблицу без заголовков или разделите значения точкой с запятой." : "По одному значению на строку, без заголовка."}
        </p>
        <p className={styles.batchFormat} id={hintId}>{labels.join(" → ")}</p>
        <textarea id={id} ref={textarea} className="control" rows={4} value={text} spellCheck={false} aria-invalid={!!error || undefined}
          aria-describedby={`${formatId} ${hintId} ${id}-help${error ? ` ${errorId}` : ""}`} onChange={event => {
            setText(event.target.value);
            if (error) setError(undefined);
          }} />
        {error && <p className={styles.error} id={errorId} ref={errorMessage} role="alert">{error.message}</p>}
        <div className={styles.batchHelp} id={`${id}-help`}>
          {columns.price && <p>Пустая цена — общая цена товара.</p>}
          {columns.stock && <p>Наличие укажите как «да» или «нет», 1 или 0.</p>}
          <p>{"rows" in result ? `После добавления — ${MAX_COMBINATIONS - available + result.rows.length} из ${MAX_COMBINATIONS} вариантов.`
            : `Свободных мест для вариантов — ${available}.`}</p>
        </div>
      </div>
      {"rows" in result && <BatchPreview draft={draft} rows={result.rows} basePrice={basePrice} />}
      <div className={styles.actions}>
        <button type="button" className="primary-button" onClick={applyList}>Добавить варианты</button>
        <button type="button" className="secondary-button" onClick={requestClose}>Отмена</button>
      </div>
    </div>
  </CatalogDialog>;
}
