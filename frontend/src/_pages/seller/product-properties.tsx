import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Listing } from "@/entities/seller";
import { normalizeText, type ProductAttribute } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import { applyPropertyList, MAX_PROPERTIES, moveProperty, PROPERTY_LENGTHS, propertyErrors, propertySuggestions,
  type PropertyDraft } from "./product-properties-model";
import { PropertyListDialog } from "./product-property-list-dialog";
import type { PropertyListEntry } from "./product-property-list";
import inventoryStyles from "./inventory.module.css";
import styles from "./product-properties.module.css";

export type { PropertyDraft } from "./product-properties-model";

const QUICK_SUGGESTIONS = 4;
const fields = [
  { field: "name", label: "Название" },
  { field: "value", label: "Значение" },
  { field: "unit", label: "Единица измерения" },
] as const;

function focusField(field?: HTMLElement | null, row?: HTMLFieldSetElement | null) {
  field?.focus({ preventScroll: true });
  (row ?? field)?.scrollIntoView({ block: row ? "start" : "center", inline: "nearest", behavior: "instant" });
}

export function ProductProperties({ properties, onChange, items, category, optionNames, onListDirty }: {
  properties: PropertyDraft[];
  onChange: (properties: PropertyDraft[]) => void;
  items: Listing[];
  category: string;
  optionNames: string[];
  onListDirty: (dirty: boolean) => void;
}) {
  const id = useId();
  const [checked, setChecked] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const [listOpen, setListOpen] = useState(false);
  const [importedCount, setImportedCount] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const disclosure = useRef<HTMLDetailsElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const nextKey = useRef(Math.max(-1, ...properties.map(property => property.key)) + 1);
  const focusTarget = useRef<{ id: string; showRow?: boolean } | null>(null);
  const availableSlots = Math.max(0, MAX_PROPERTIES - properties.length);
  const canImport = availableSlots > 0 || properties.some(property => !normalizeText(property.value));
  const suggestions = propertySuggestions(items, category, properties, optionNames);
  const quickChoices = [...suggestions.category, ...suggestions.shop];
  const categoryBatch = suggestions.categoryBatch.slice(0, availableSlots);
  const validation = propertyErrors(properties, optionNames);

  useLayoutEffect(() => {
    const target = focusTarget.current;
    if (!target) return;
    if (disclosure.current) disclosure.current.open = true;
    const field = document.getElementById(target.id);
    const row = target.showRow ? field?.closest("fieldset") : undefined;
    focusTarget.current = null;
    focusField(field ?? addButton.current, row);
  }, [properties, expanded]);

  function expandRow(key: number, open: boolean) {
    setExpanded(previous => {
      const next = new Set(previous);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function add(definitions: Array<Pick<ProductAttribute, "name" | "unit">>) {
    const additions = definitions.slice(0, availableSlots).map(definition => ({
      ...definition, key: nextKey.current++, value: "",
    }));
    const first = additions[0];
    if (!first) return;
    focusTarget.current = { id: `${id}-${first.name ? "value" : "name"}-${first.key}`, showRow: !first.name };
    if (!first.name) {
      setExpanded(previous => {
        const next = new Set([first.key]);
        properties.forEach(({ key }, index) => {
          const { name, value, unit } = validation[index];
          if (previous.has(key) && (name || value || unit)) next.add(key);
        });
        return next;
      });
    }
    setImportedCount(0);
    onChange([...properties, ...additions]);
  }

  function remove(index: number) {
    const neighbour = properties[index + 1] ?? properties[index - 1];
    focusTarget.current = { id: neighbour ? `${id}-value-${neighbour.key}` : `${id}-add` };
    expandRow(properties[index].key, false);
    setImportedCount(0);
    onChange(properties.filter((_, position) => position !== index));
  }

  function reorder(index: number, step: -1 | 1) {
    const next = moveProperty(properties, index, step);
    if (next === properties) return;
    const { key, name } = properties[index];
    focusTarget.current = { id: `${id}-${step < 0 ? "up" : "down"}-${key}` };
    const title = normalizeText(name);
    setAnnouncement(`${title ? `«${title}»` : "Характеристика"} теперь на месте ${index + step + 1} из ${properties.length}.`);
    onChange(next);
  }

  function closeList() {
    setListOpen(false);
    requestAnimationFrame(() => { importButton.current?.focus(); });
  }

  function applyList(rows: PropertyListEntry[]) {
    const result = applyPropertyList(properties, rows, () => nextKey.current++);
    if (!result.applied.length) {
      closeList();
      return;
    }
    focusTarget.current = { id: `${id}-value-${result.applied[0]}` };
    setListOpen(false);
    setImportedCount(result.applied.length);
    onChange(result.properties);
  }

  function suggestionButton(definition: Pick<ProductAttribute, "name" | "unit">) {
    const { name, unit } = definition;
    return <button key={name} type="button" className={`option ${styles.choice}`} onClick={() => add([definition])}>
      <Icon name="plus" size={16} /> <span><span className="sr-only">Добавить </span>{name}{unit && `, ${unit}`}</span>
    </button>;
  }

  return <section className={styles.section} aria-labelledby={`${id}-title`}>
    <details ref={disclosure} className={inventoryStyles.disclosure} onInvalidCapture={event => {
      setChecked(true);
      const field = event.target;
      if (!(field instanceof HTMLInputElement)) return;
      if (field.form?.querySelector("input:invalid, select:invalid, textarea:invalid") !== field) return;
      event.currentTarget.open = true;
      const row = field.closest<HTMLElement>("[data-property-key]");
      if (row?.dataset.expanded === "false" && field.dataset.propertyField !== "value") {
        // Reveal the input before the browser tries to focus an invalid field.
        row.dataset.expanded = "true";
        expandRow(Number(row.dataset.propertyKey), true);
      }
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
        <div className={styles.toolbar}>
          <button id={`${id}-add`} ref={addButton} type="button" className={`option ${styles.action}`}
            disabled={!availableSlots} onClick={() => add([{ name: "" }])}>
            <Icon name="plus" size={18} /> Добавить характеристику
          </button>
          <button ref={importButton} type="button" className={`option ${styles.action}`} aria-haspopup="dialog"
            disabled={!canImport} onClick={event => {
              event.currentTarget.focus({ preventScroll: true });
              setImportedCount(0);
              setListOpen(true);
            }}><Icon name="copy" size={18} /> Вставить списком</button>
        </div>
        {importedCount > 0 && <p className="feedback" role="status">Вставлено характеристик: {importedCount}.</p>}
        <p className="sr-only" role="status">{announcement}</p>
        {!properties.length && !quickChoices.length && <p className={inventoryStyles.hint}>
          Например, укажите материал, состав или страну производства.
        </p>}
        {properties.map((property, index) => {
          const isExpanded = expanded.has(property.key);
          const name = normalizeText(property.name);
          const unit = normalizeText(property.unit ?? "");
          const rowName = name ? `характеристику «${name}»` : `характеристику ${index + 1}`;
          const errors = validation[index];
          const hiddenError = !isExpanded && (checked ? errors.name || errors.unit : (name && errors.name) || (unit && errors.unit));
          return <fieldset className={styles.row} key={property.key}>
            <legend className="sr-only">Характеристика {index + 1}</legend>
            <div className={styles.rowFields} data-expanded={isExpanded} data-property-key={property.key}>
              {fields.map(({ field, label }) => {
                const fieldId = `${id}-${field}-${property.key}`;
                const value = property[field] ?? "";
                const error = errors[field];
                const showError = !!error && (checked || !!value);
                return <div key={field} id={`${fieldId}-field`} className={`${inventoryStyles.field} ${styles[field]}`}>
                  <label htmlFor={fieldId}>{field === "value" && !isExpanded ? <>
                    <span className="sr-only">Значение: </span>{name || `Характеристика ${index + 1}`}{unit && <span className={styles.unitLabel}> · {unit}</span>}
                  </> : label}</label>
                  <input id={fieldId} data-property-field={field} className={`control ${styles.control}`} value={value}
                    ref={input => input?.setCustomValidity(error ?? "")}
                    onChange={event => onChange(properties.map(entry => entry.key === property.key
                      ? { ...entry, [field]: event.target.value } : entry))}
                    maxLength={PROPERTY_LENGTHS[field]} required={field !== "unit"}
                    placeholder={field === "unit" ? "Необязательно" : undefined}
                    aria-invalid={showError || undefined} aria-describedby={showError ? `${fieldId}-error` : undefined} />
                  {showError && <p className={inventoryStyles.fieldError} id={`${fieldId}-error`}>{error}</p>}
                </div>;
              })}
              <div className={styles.rowControls}>
                <button id={`${id}-up-${property.key}`} className={`icon-button ${styles.rowButton}`} type="button"
                  aria-disabled={index === 0} title="Поднять выше" aria-label={`Поднять ${rowName} выше`}
                  onClick={() => reorder(index, -1)}><span className={styles.up}><Icon name="down" size={18} /></span></button>
                <button id={`${id}-down-${property.key}`} className={`icon-button ${styles.rowButton}`} type="button"
                  aria-disabled={index === properties.length - 1} title="Опустить ниже" aria-label={`Опустить ${rowName} ниже`}
                  onClick={() => reorder(index, 1)}><Icon name="down" size={18} /></button>
                <button type="button" className={`icon-button ${styles.rowButton}`} aria-expanded={isExpanded}
                  aria-controls={`${id}-name-${property.key}-field ${id}-unit-${property.key}-field`}
                  title={isExpanded ? "Свернуть правку" : "Править название и единицу"}
                  aria-label={isExpanded ? `Свернуть ${rowName}` : `Редактировать ${rowName}`} onClick={() => {
                    if (!isExpanded) focusTarget.current = { id: `${id}-name-${property.key}` };
                    expandRow(property.key, !isExpanded);
                  }}><Icon name={isExpanded ? "check" : "edit"} size={18} /></button>
                {isExpanded && <button type="button" className={`icon-button ${inventoryStyles.danger} ${styles.rowButton}`}
                  aria-label={`Удалить ${rowName}`} title="Удалить характеристику" onClick={() => remove(index)}><Icon name="trash" size={18} /></button>}
              </div>
              {hiddenError && <p className={`${inventoryStyles.fieldError} ${styles.hiddenError}`}>{hiddenError}</p>}
            </div>
          </fieldset>;
        })}
        {properties.length > 0 && availableSlots > 0 && <button type="button" className={`option ${styles.action}`}
          aria-label="Добавить ещё одну характеристику" onClick={() => add([{ name: "" }])}>
          <Icon name="plus" size={18} /> Добавить ещё
        </button>}
        {availableSlots > 0 && quickChoices.length > 0 && <div className={styles.suggestions}>
          <p className={inventoryStyles.hint}>Из каталога. Значения заполните для этого товара.</p>
          <div className={styles.choices}>{quickChoices.slice(0, QUICK_SUGGESTIONS).map(suggestionButton)}</div>
          {quickChoices.length > QUICK_SUGGESTIONS && <details className={styles.more}>
            <summary className={inventoryStyles.disclosureLabel}>Ещё названия <Icon name="down" size={16} /></summary>
            <div className={styles.choices}>{quickChoices.slice(QUICK_SUGGESTIONS).map(suggestionButton)}</div>
          </details>}
          {categoryBatch.length > 1 && <button type="button" className={`option ${styles.action}`}
            onClick={() => add(categoryBatch)}>
            <Icon name="copy" size={16} /> Добавить набор из категории ({categoryBatch.length})
          </button>}
        </div>}
        {!availableSlots && <p className={inventoryStyles.hint}>Добавлено 15 характеристик. Удалите одну, чтобы добавить новую.</p>}
      </div>
    </details>
    {listOpen && <PropertyListDialog properties={properties} optionNames={optionNames} close={closeList} apply={applyList} onDirty={onListDirty} />}
  </section>;
}
