import { propertyValue, type ProductAttribute } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import { PastedListDialog } from "./pasted-list-dialog";
import { MAX_PROPERTIES } from "./product-properties-model";
import { readPropertyList, type PropertyListEntry } from "./product-property-list";
import styles from "./product-options.module.css";

function PropertyPreview({ rows }: { rows: PropertyListEntry[] }) {
  // Existing placeholders keep their positions. Appended properties keep
  // their relative order even if the table also fills earlier placeholders.
  const ordered = [...rows].sort((a, b) => (a.index ?? MAX_PROPERTIES) - (b.index ?? MAX_PROPERTIES));
  return <details className={styles.batchPreview}>
    <summary><span>Сверить характеристики ({rows.length})</span><Icon name="down" size={18} /></summary>
    <ol>
      {ordered.map(({ property }) => <li key={property.name} className={styles.attribute}>
        <span>{property.name}</span><strong>{propertyValue(property)}</strong>
      </li>)}
    </ol>
  </details>;
}

export function PropertyListDialog({ properties, optionNames, apply, close, onDirty }: {
  properties: ProductAttribute[];
  optionNames: string[];
  apply: (rows: PropertyListEntry[]) => void;
  close: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  return <PastedListDialog title="Вставить характеристики" action="Добавить в карточку" label="Текст или таблица"
    read={text => readPropertyList(text, properties, optionNames)} apply={apply} close={close} onDirty={onDirty}
    instructions="По одной строке на характеристику. Таблицу вставляйте без заголовков."
    example="Название → Значение → Единица (если есть)"
    help={rows => {
      const total = properties.length + (rows?.filter(row => row.index === undefined).length ?? 0);
      return <>
        {!rows && <p>Например, «Материал: керамика» или «Объём; 350; мл».</p>}
        {properties.length > 0 && <p>Список заполнит пустые поля с теми же названиями. Остальные значения сохранятся.</p>}
        <p>{rows ? "После вставки" : "В карточке"} — {total} из {MAX_PROPERTIES} характеристик.</p>
      </>;
    }}
    preview={rows => <PropertyPreview rows={rows} />} />;
}
