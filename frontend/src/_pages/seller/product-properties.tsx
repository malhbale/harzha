import { useEffect, useRef } from "react";
import type { ProductAttribute } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import styles from "./inventory.module.css";

export type PropertyDraft = ProductAttribute & { key: number };

const MAX_PROPERTIES = 15;

export function ProductProperties({ properties, onChange }: {
  properties: PropertyDraft[];
  onChange: (properties: PropertyDraft[]) => void;
}) {
  const rows = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const nextKey = useRef(properties.length);
  const focusIndex = useRef<number | null>(null);

  useEffect(() => {
    if (focusIndex.current === null) return;
    const field = rows.current?.children[focusIndex.current]?.querySelector("input");
    focusIndex.current = null;
    (field ?? addButton.current)?.focus();
  }, [properties]);

  function update(key: number, patch: Partial<ProductAttribute>) {
    onChange(properties.map(property => property.key === key ? { ...property, ...patch } : property));
  }

  return <section className={styles.panel} aria-labelledby="product-properties-title">
    <h3 id="product-properties-title">Характеристики для карточки</h3>
    <p className={styles.hint}>Необязательно. Покупатель увидит их в карточке товара. Для книги можно указать автора.</p>
    {properties.length > 0 && <div className={styles.variants} ref={rows}>
      {properties.map(({ key, name, value, unit }, index) => <fieldset className={styles.variant} key={key}>
        <legend>Характеристика {index + 1}</legend>
        <div className={styles.variantFields}>
          <label>Название
            <input className="control" value={name} onChange={event => update(key, { name: event.target.value })}
              maxLength={40} pattern=".*\S.*" required />
          </label>
          <label>Значение
            <input className="control" value={value} onChange={event => update(key, { value: event.target.value })}
              maxLength={120} pattern=".*\S.*" required />
          </label>
          <label>Единица измерения (необязательно)
            <input className="control" value={unit ?? ""} onChange={event => update(key, { unit: event.target.value })} maxLength={12} />
          </label>
        </div>
        <div className={styles.propertyActions}>
          <button type="button" className={`icon-button ${styles.danger}`} aria-label={`Удалить характеристику ${index + 1}`}
            title="Удалить характеристику" onClick={() => {
              focusIndex.current = Math.min(index, properties.length - 2);
              onChange(properties.filter(property => property.key !== key));
            }}><Icon name="trash" size={18} /></button>
        </div>
      </fieldset>)}
    </div>}
    <button ref={addButton} type="button" className="option" disabled={properties.length >= MAX_PROPERTIES} onClick={() => {
      focusIndex.current = properties.length;
      onChange([...properties, { key: nextKey.current++, name: "", value: "" }]);
    }}><Icon name="plus" size={18} /> Добавить характеристику</button>
    {properties.length >= MAX_PROPERTIES && <p className={styles.hint}>Добавлено 15 характеристик. Удалите одну, чтобы добавить новую.</p>}
  </section>;
}
