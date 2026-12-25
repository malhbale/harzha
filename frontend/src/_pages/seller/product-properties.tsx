import { useEffect, useRef, useState } from "react";
import type { ProductAttribute } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import styles from "./inventory.module.css";

export type PropertyDraft = ProductAttribute & { key: number };

const MAX_PROPERTIES = 15;

export function ProductProperties({ properties, onChange }: {
  properties: PropertyDraft[];
  onChange: (properties: PropertyDraft[]) => void;
}) {
  const [checked, setChecked] = useState(false);
  const disclosure = useRef<HTMLDetailsElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const nextKey = useRef(properties.length);
  const focusIndex = useRef<number | null>(null);

  function openRows() {
    if (disclosure.current) disclosure.current.open = true;
  }

  useEffect(() => {
    if (focusIndex.current === null) return;
    openRows();
    const field = rows.current?.children[focusIndex.current]?.querySelector("input") ?? addButton.current;
    focusIndex.current = null;
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [properties]);

  function update(key: number, patch: Partial<ProductAttribute>) {
    onChange(properties.map(property => property.key === key ? { ...property, ...patch } : property));
  }

  return <section className={styles.properties} aria-label="Характеристики для карточки">
    {properties.length > 0 ? <details className={styles.disclosure} ref={disclosure} onInvalidCapture={() => {
      openRows();
      setChecked(true);
    }}>
      <summary className={styles.disclosureLabel}>
        <span>Характеристики для карточки <small>{properties.length}</small></span><Icon name="down" size={18} />
      </summary>
      <div className={styles.variants} ref={rows}>
        {properties.map(({ key, name, value, unit }, index) => {
          const nameId = `property-name-${key}`;
          const valueId = `property-value-${key}`;
          const emptyName = checked && !name.trim();
          const emptyValue = checked && !value.trim();
          return <fieldset className={styles.variant} key={key}>
            <legend>Характеристика {index + 1}</legend>
            <div className={styles.variantFields}>
              <div className={styles.field}>
                <label htmlFor={nameId}>Название</label>
                <input id={nameId} className="control" value={name} onChange={event => update(key, { name: event.target.value })}
                  maxLength={40} pattern=".*\S.*" required aria-invalid={emptyName || undefined}
                  aria-describedby={emptyName ? `${nameId}-error` : undefined} />
                {emptyName && <p className={styles.fieldError} id={`${nameId}-error`}>Введите название.</p>}
              </div>
              <div className={styles.field}>
                <label htmlFor={valueId}>Значение</label>
                <input id={valueId} className="control" value={value} onChange={event => update(key, { value: event.target.value })}
                  maxLength={120} pattern=".*\S.*" required aria-invalid={emptyValue || undefined}
                  aria-describedby={emptyValue ? `${valueId}-error` : undefined} />
                {emptyValue && <p className={styles.fieldError} id={`${valueId}-error`}>Введите значение.</p>}
              </div>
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
          </fieldset>;
        })}
      </div>
    </details> : <h3>Характеристики для карточки</h3>}
    <button ref={addButton} type="button" className="option" disabled={properties.length >= MAX_PROPERTIES} onClick={() => {
      focusIndex.current = properties.length;
      onChange([...properties, { key: nextKey.current++, name: "", value: "" }]);
    }}><Icon name="plus" size={18} /> Добавить характеристику</button>
    {properties.length >= MAX_PROPERTIES && <p className={styles.hint}>Достигнут предел в 15 характеристик.</p>}
  </section>;
}
