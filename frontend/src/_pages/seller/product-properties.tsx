import { useEffect, useId, useRef, useState } from "react";
import type { Listing } from "@/entities/seller";
import type { ProductAttribute } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import { MAX_PROPERTIES, PROPERTY_LENGTHS, propertyErrors, propertySuggestions } from "./product-properties-model";
import inventoryStyles from "./inventory.module.css";
import styles from "./product-properties.module.css";

export type PropertyDraft = ProductAttribute & { key: number };

const QUICK_SUGGESTIONS = 4;
const fields = [
  { field: "name", label: "Название" },
  { field: "value", label: "Значение" },
  { field: "unit", label: "Единица измерения" },
] as const;

function focusField(field?: HTMLElement | null) {
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
}

export function ProductProperties({ properties, onChange, items, category, optionNames }: {
  properties: PropertyDraft[];
  onChange: (properties: PropertyDraft[]) => void;
  items: Listing[];
  category: string;
  optionNames: string[];
}) {
  const id = useId();
  const [checked, setChecked] = useState(false);
  const disclosure = useRef<HTMLDetailsElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const nextKey = useRef(Math.max(-1, ...properties.map(property => property.key)) + 1);
  const focusTarget = useRef<string | null>(null);
  const availableSlots = Math.max(0, MAX_PROPERTIES - properties.length);
  const suggestions = propertySuggestions(items, category, properties, optionNames);
  const quickChoices = [...suggestions.category, ...suggestions.shop];
  const categoryBatch = suggestions.category.slice(0, availableSlots);
  const validation = propertyErrors(properties, optionNames);

  useEffect(() => {
    if (focusTarget.current === null) return;
    if (disclosure.current) disclosure.current.open = true;
    const field = document.getElementById(focusTarget.current) ?? addButton.current;
    focusTarget.current = null;
    focusField(field);
  }, [properties]);

  function add(definitions: Array<Pick<ProductAttribute, "name" | "unit">>) {
    const additions = definitions.slice(0, availableSlots).map(definition => ({
      ...definition, key: nextKey.current++, value: "",
    }));
    const first = additions[0];
    if (!first) return;
    focusTarget.current = `${id}-${first.name ? "value" : "name"}-${first.key}`;
    onChange([...properties, ...additions]);
  }

  function remove(index: number) {
    const neighbour = properties[index + 1] ?? properties[index - 1];
    focusTarget.current = neighbour ? `${id}-name-${neighbour.key}` : `${id}-add`;
    onChange(properties.filter((_, position) => position !== index));
  }

  function suggestionButton(definition: Pick<ProductAttribute, "name" | "unit">) {
    const { name, unit } = definition;
    return <button key={name} type="button" className={`option ${styles.choice}`} onClick={() => add([definition])}>
      <Icon name="plus" size={16} /> <span><span className="sr-only">Добавить </span>{name}{unit && `, ${unit}`}</span>
    </button>;
  }

  return <section className={styles.section} aria-labelledby={`${id}-title`}>
    <details ref={disclosure} className={inventoryStyles.disclosure} onInvalidCapture={event => {
      event.currentTarget.open = true;
      setChecked(true);
      const field = event.target;
      if (!(field instanceof HTMLInputElement)) return;
      if (field.form?.querySelector("input:invalid, select:invalid, textarea:invalid") !== field) return;
      requestAnimationFrame(() => {
        if (field.isConnected && !field.validity.valid && document.activeElement !== field) focusField(field);
      });
    }}>
      <summary className={inventoryStyles.disclosureLabel} id={`${id}-title`}>
        <span>Характеристики для карточки {properties.length > 0 && <small>{properties.length}</small>}</span>
        <Icon name="down" size={18} />
      </summary>
      <div className={styles.body}>
        <p className={inventoryStyles.hint}>Характеристики описывают товар в карточке. Параметры выбора задают варианты покупки.</p>
        {!properties.length && !quickChoices.length && <p className={inventoryStyles.hint}>
          Например, укажите материал, состав или страну производства.
        </p>}
        {properties.map((property, index) => <fieldset className={styles.row} key={property.key}>
          <legend className="sr-only">Характеристика {index + 1}</legend>
          <div className={styles.rowFields}>
            {fields.map(({ field, label }) => {
              const fieldId = `${id}-${field}-${property.key}`;
              const value = property[field] ?? "";
              const error = validation[index][field];
              const showError = !!error && (checked || !!value);
              return <div key={field} className={field === "name" ? `${inventoryStyles.field} ${styles.name}` : inventoryStyles.field}>
                <label htmlFor={fieldId}>{label}</label>
                <input id={fieldId} className="control" value={value}
                  ref={input => input?.setCustomValidity(error ?? "")}
                  onChange={event => onChange(properties.map(entry => entry.key === property.key
                    ? { ...entry, [field]: event.target.value } : entry))}
                  maxLength={PROPERTY_LENGTHS[field]} required={field !== "unit"}
                  placeholder={field === "unit" ? "Необязательно" : undefined}
                  aria-invalid={showError || undefined} aria-describedby={showError ? `${fieldId}-error` : undefined} />
                {showError && <p className={inventoryStyles.fieldError} id={`${fieldId}-error`}>{error}</p>}
              </div>;
            })}
            <button type="button" className={`icon-button ${inventoryStyles.danger} ${styles.remove}`} aria-label={
              property.name.trim() ? `Удалить характеристику «${property.name.trim()}»` : `Удалить характеристику ${index + 1}`
            } title="Удалить характеристику" onClick={() => remove(index)}><Icon name="trash" size={18} /></button>
          </div>
        </fieldset>)}
        <button id={`${id}-add`} ref={addButton} type="button" className={`option ${styles.action}`}
          disabled={!availableSlots} onClick={() => add([{ name: "" }])}>
          <Icon name="plus" size={18} /> Добавить характеристику
        </button>
        {availableSlots > 0 && quickChoices.length > 0 && <div className={styles.suggestions}>
          <p className={inventoryStyles.hint}>Из каталога. Значения заполните для этого товара.</p>
          <div className={styles.choices}>{quickChoices.slice(0, QUICK_SUGGESTIONS).map(suggestionButton)}</div>
          {quickChoices.length > QUICK_SUGGESTIONS && <details className={styles.more}>
            <summary className={inventoryStyles.disclosureLabel}>Ещё названия <Icon name="down" size={16} /></summary>
            <div className={styles.choices}>{quickChoices.slice(QUICK_SUGGESTIONS).map(suggestionButton)}</div>
          </details>}
          {categoryBatch.length > 1 && <button type="button" className={`option ${styles.action}`}
            onClick={() => add(categoryBatch.map(({ name }) => ({ name })))}>
            <Icon name="copy" size={16} /> Добавить названия из категории ({categoryBatch.length})
          </button>}
        </div>}
        {!availableSlots && <p className={inventoryStyles.hint}>Добавлено 15 характеристик. Удалите одну, чтобы добавить новую.</p>}
      </div>
    </details>
  </section>;
}
