import { useState } from "react";
import { formatCompactRubles, parsePrice } from "@/shared/lib/money";
import { propertyValue } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import { PastedListDialog } from "./pasted-list-dialog";
import {
  appendVariantList, batchCapacity, readVariantList, type VariantListColumns, type VariantListRow,
} from "./product-options-batch";
import { draftValues, MAX_COMBINATIONS, optionValueNames, type OptionsDraft } from "./product-options-model";
import styles from "./product-options.module.css";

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

export function VariantListDialog({ draft, basePrice, close, add, onDirty }: {
  draft: OptionsDraft;
  basePrice: string;
  close: () => void;
  onDirty: (dirty: boolean) => void;
  add: (rows: VariantListRow[]) => void;
}) {
  const [columns, setColumns] = useState<VariantListColumns>({ price: false, stock: false });
  const multiple = draft.options.length > 1 || columns.price || columns.stock;
  const labels = draft.options.map(({ name, unit }) => unit.trim() ? `${name.trim()} (${unit.trim()})` : name.trim());
  if (columns.price) labels.push("Цена, ₽");
  if (columns.stock) labels.push("Наличие");
  const available = batchCapacity(draft);

  function toggle(column: keyof VariantListColumns) {
    setColumns(previous => ({ ...previous, [column]: !previous[column] }));
  }

  return <PastedListDialog title="Добавить варианты списком" action="Добавить варианты" label="Значения вариантов"
    read={text => readVariantList(text, draft, columns)} apply={add} close={close} onDirty={onDirty}
    instructions={multiple ? "Вставьте таблицу без заголовков или разделите значения точкой с запятой." : "По одному значению на строку, без заголовка."}
    example={labels.join(" → ")}
    settings={<fieldset className={styles.batchColumns}>
        <legend>Дополнительные столбцы</legend>
        <div className={styles.actions}>
          <label><input type="checkbox" checked={columns.price} onChange={() => toggle("price")} />Цена, ₽</label>
          <label><input type="checkbox" checked={columns.stock} onChange={() => toggle("stock")} />Наличие</label>
        </div>
      </fieldset>}
    help={rows => <>
      {columns.price && <p>Пустая цена — общая цена товара.</p>}
      {columns.stock && <p>Наличие укажите как «да» или «нет», 1 или 0.</p>}
      <p>{rows ? `После добавления — ${MAX_COMBINATIONS - available + rows.length} из ${MAX_COMBINATIONS} вариантов.`
        : `Свободных мест для вариантов — ${available}.`}</p>
    </>}
    preview={rows => <BatchPreview draft={draft} rows={rows} basePrice={basePrice} />} />;
}
