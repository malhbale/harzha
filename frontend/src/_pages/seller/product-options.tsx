import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/shared/ui/icon";
import { CatalogDialog } from "./product-detail";
import { VariantListDialog } from "./product-options-batch-dialog";
import { appendVariantList, type VariantListRow } from "./product-options-batch";
import {
  hasColorOption, MAX_COMBINATIONS, MAX_OPTIONS, MAX_OPTION_VALUE, newCombination, quickOptions, templates,
  type CombinationDraft, type OptionDraft, type OptionsDraft, type validateOptions,
} from "./product-options-model";
import { ProductOptionsPreview } from "./product-options-preview";
import styles from "./product-options.module.css";
import inventoryStyles from "./inventory.module.css";

type Preset = Pick<OptionDraft, "name" | "unit">[];
type Confirmation = { preset: Preset } | { option: number };

function focusDraftField(field?: HTMLElement | null, block: ScrollLogicalPosition = "center") {
  const disclosure = field?.closest("details");
  if (disclosure) disclosure.open = true;
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block, inline: "nearest", behavior: "instant" });
}

export function ProductOptionsEditor({ draft, onChange, validation, validationRequest, presets, suggested, title, sku,
  basePrice, removeOptions, newKey, onListDirty }: {
  draft: OptionsDraft;
  onChange: (draft: OptionsDraft) => void;
  validation: ReturnType<typeof validateOptions>;
  validationRequest: number;
  presets: boolean;
  suggested: Preset[];
  title: string;
  sku: string;
  basePrice: string;
  onListDirty: (dirty: boolean) => void;
  removeOptions?: () => void;
  newKey: (type: "option" | "variant") => string;
}) {
  const [selected, select] = useState(draft.variants[0].key);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [batchOpen, setBatchOpen] = useState(false);
  const [checkParameters, setCheckParameters] = useState(false);
  const section = useRef<HTMLElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const focusKey = useRef<string>(null);
  const lastValidation = useRef(validationRequest);
  const { options, variants } = draft;
  const showErrors = validationRequest > 0;
  const showSwatch = hasColorOption(options);
  const atLimit = variants.length >= MAX_COMBINATIONS;
  const usesBasePrice = variants.some(variant => !variant.price.trim());

  useEffect(() => {
    if (!focusKey.current) return;
    focusRow(focusKey.current);
    focusKey.current = null;
  }, [draft]);

  useEffect(() => {
    if (validationRequest === lastValidation.current) return;
    lastValidation.current = validationRequest;
    if (!validation.valid) focusDraftField(section.current?.querySelector<HTMLInputElement>("[aria-invalid=true]"));
  }, [validation.valid, validationRequest]);

  function focusRow(key: string) {
    focusDraftField(section.current?.querySelector<HTMLInputElement>(`[data-draft-row="${CSS.escape(key)}"] input`));
  }

  function updateOption(index: number, patch: Partial<OptionDraft>) {
    onChange({ options: options.map((option, position) => position === index ? { ...option, ...patch } : option), variants });
  }

  function updateVariant(index: number, patch: Partial<CombinationDraft>) {
    onChange({ options, variants: variants.map((variant, position) => position === index ? { ...variant, ...patch } : variant) });
  }

  function addOption() {
    const key = newKey("option");
    focusKey.current = key;
    onChange({
      options: [...options, { key, name: "", unit: "" }],
      variants: variants.map(variant => ({ ...variant, values: [...variant.values, ""] })),
    });
  }

  function removeOption(index: number) {
    focusKey.current = options[index + 1]?.key ?? options[index - 1].key;
    onChange({
      options: options.filter((_, position) => position !== index),
      variants: variants.map(variant => ({ ...variant, values: variant.values.filter((_, position) => position !== index) })),
    });
  }

  function applyPreset(preset: Preset) {
    const nextOptions = preset.map(option => ({ ...option, key: newKey("option") }));
    const row = newCombination(newKey("variant"), nextOptions.length, variants[0].inStock);
    focusKey.current = nextOptions[0].key;
    setCheckParameters(false);
    select(row.key);
    onChange({ options: nextOptions, variants: [row] });
  }

  function choosePreset(preset: Preset) {
    if (options.length === preset.length && options.every(({ name, unit }, index) =>
      name.trim() === preset[index].name && unit.trim() === preset[index].unit)) {
      focusRow(options[0].key);
      return;
    }
    const hasInput = options.some(option => option.id || option.name.trim() || option.unit.trim()) ||
      variants.length > 1 || variants.some(variant => variant.price.trim() || variant.swatch.trim() || variant.values.some(value => value.trim()));
    if (hasInput) setConfirmation({ preset });
    else applyPreset(preset);
  }

  function addVariant(index?: number) {
    if (atLimit) return;
    const key = newKey("variant");
    focusKey.current = key;
    const next = [...variants];
    if (index === undefined) next.push(newCombination(key, options.length));
    else next.splice(index + 1, 0, { ...variants[index], key, values: [...variants[index].values] });
    select(key);
    onChange({ options, variants: next });
  }

  function openBatch() {
    const invalid = validation.fields.findIndex(Boolean);
    if (invalid !== -1) {
      setCheckParameters(true);
      focusRow(options[invalid].key);
    } else setBatchOpen(true);
  }

  function addBatch(rows: VariantListRow[]) {
    const next = appendVariantList(draft, rows, () => newKey("variant"));
    focusKey.current = next.added[0].key;
    select(next.added[0].key);
    setBatchOpen(false);
    onChange({ options, variants: next.variants });
  }

  function removeVariant(index: number) {
    const next = variants.filter((_, position) => position !== index);
    focusKey.current = next[Math.min(index, next.length - 1)].key;
    if (variants[index].key === selected) select(focusKey.current);
    onChange({ options, variants: next });
  }

  return <section ref={section} className={inventoryStyles.panel} aria-labelledby="product-options-title">
    <h3 id="product-options-title" tabIndex={-1}>Варианты товара</h3>
    <div className={styles.editor}>
      <details className={styles.axes} open={presets}>
        <summary className={inventoryStyles.disclosureLabel}>
          <span>Параметры выбора <small>{options.flatMap(option => option.name.trim() || []).join(" · ")}</small></span>
          <Icon name="down" size={18} />
        </summary>
        <div className={styles.section}>
          {presets && <>
            <div className={styles.presets}>
              {suggested.length > 0 && <>
                <p className={styles.hint} id="category-preset-label">Параметры из этой категории</p>
                <div role="group" aria-labelledby="category-preset-label" className={styles.actions}>
                  {suggested.map(preset => {
                    const label = preset.map(({ name, unit }) => unit ? `${name}, ${unit}` : name).join(" · ");
                    return <button key={JSON.stringify(preset)} type="button" className="option" onClick={() => choosePreset(preset)}>
                      <Icon name="copy" size={16} /><span>{label}</span>
                    </button>;
                  })}
                </div>
              </>}
              <p className={styles.hint} id="quick-option-label">Начать с одного параметра</p>
              <div role="group" aria-labelledby="quick-option-label" className={styles.actions}>
                {Object.entries(quickOptions).map(([label, option]) => <button key={label} type="button" className="option"
                  onClick={() => choosePreset([option])}>{label}</button>)}
              </div>
              <p className={styles.hint} id="option-template-label">Шаблоны</p>
              <div role="group" aria-labelledby="option-template-label" className={styles.actions}>
                {Object.entries(templates).map(([label, preset]) => <button key={label} type="button" className="option"
                  onClick={() => choosePreset(preset)}>{label}</button>)}
              </div>
            </div>
          </>}
          <div className={styles.rows}>
            {options.map((option, index) => <fieldset className={styles.row} key={option.key} data-draft-row={option.key}>
              <legend>Параметр {index + 1}</legend>
              <div className={styles.grid}>
                <DraftInput label="Название параметра" value={option.name} maxLength={40}
                  update={name => updateOption(index, { name })} error={showErrors || checkParameters ? validation.fields[index] : undefined} />
                <DraftInput label="Единица измерения (необязательно)" value={option.unit} maxLength={12}
                  update={unit => updateOption(index, { unit })} />
              </div>
              {options.length > 1 && <div className={styles.actions}>
                <button type="button" className={`icon-button ${inventoryStyles.danger}`} onClick={() => {
                  if (option.id || variants.some(variant => variant.values[index]?.trim())) setConfirmation({ option: index });
                  else removeOption(index);
                }} aria-label={`Удалить параметр ${index + 1}`} title="Удалить параметр"><Icon name="trash" size={18} /></button>
              </div>}
            </fieldset>)}
          </div>
          {options.length < MAX_OPTIONS && <button type="button" className="option" onClick={addOption}>
            <Icon name="plus" size={18} /> Добавить параметр
          </button>}
        </div>
      </details>
      <section className={`${styles.section} ${styles.variantSection}`} aria-labelledby="variant-list-title">
        <h4 id="variant-list-title">Варианты</h4>
        {options.length > 1 && <p className={styles.hint}>Укажите доступные сочетания параметров, по одному на вариант.</p>}
        {usesBasePrice && <p className={styles.hint}>{basePrice.trim()
          ? "Для вариантов без своей цены действует основная цена товара."
          : "Укажите основную цену товара для вариантов без своей цены."}</p>}
        <div className={styles.actions}>
          <button type="button" className="option" disabled={atLimit} onClick={() => addVariant()}>
            <Icon name="plus" size={18} /> Добавить вариант
          </button>
          <button type="button" className="option" disabled={atLimit} onClick={openBatch}>Добавить списком</button>
        </div>
        {atLimit && <p className={styles.hint}>Достигнут предел в {MAX_COMBINATIONS} вариантов.</p>}
        <div className={styles.rows}>
          {variants.map((variant, index) => {
            const issues = validation.rows[index];
            return <fieldset className={styles.row} key={variant.key} data-draft-row={variant.key}>
              <legend>Вариант {index + 1}</legend>
              <div className={styles.grid}>
                {options.map((option, position) => {
                  const name = option.name.trim() || `Значение параметра ${position + 1}`;
                  const unit = option.unit.trim();
                  return <DraftInput key={option.key} label={unit ? `${name}, ${unit}` : name}
                    value={variant.values[position]} maxLength={MAX_OPTION_VALUE}
                    error={(showErrors ? issues.values[position] : undefined) ?? (position === 0 ? issues.duplicate : undefined)}
                    update={value => updateVariant(index, { values: variant.values.map((current, column) => column === position ? value : current) })} />;
                })}
                <DraftInput label="Цена варианта, ₽" value={variant.price} maxLength={14} inputMode="decimal"
                  error={issues.price} update={price => updateVariant(index, { price })} />
                {showSwatch && <DraftInput label="Образец цвета HEX (необязательно)" value={variant.swatch} maxLength={7}
                  error={issues.swatch} update={swatch => updateVariant(index, { swatch })} />}
              </div>
              <div className={styles.actions}>
                <label className={inventoryStyles.stock}><input type="checkbox" checked={variant.inStock}
                  onChange={event => updateVariant(index, { inStock: event.target.checked })} /> В наличии</label>
                <button type="button" className="option" onClick={() => { select(variant.key); focusDraftField(previewHeading.current, "start"); }}
                  aria-label={`Сверить вариант ${index + 1}`}>Сверить</button>
                <button type="button" className="icon-button" disabled={atLimit} onClick={() => addVariant(index)}
                  aria-label={`Копировать вариант ${index + 1}`} title="Копировать вариант"><Icon name="copy" size={18} /></button>
                {variants.length > 1 && <button type="button" className={`icon-button ${inventoryStyles.danger}`} onClick={() => removeVariant(index)}
                  aria-label={`Удалить вариант ${index + 1}`} title="Удалить вариант"><Icon name="trash" size={18} /></button>}
              </div>
            </fieldset>;
          })}
        </div>
        {removeOptions && <button type="button" className="option" onClick={removeOptions}>Оставить товар без вариантов</button>}
      </section>
      <ProductOptionsPreview draft={draft} selected={selected} select={select} title={title} sku={sku} basePrice={basePrice}
        heading={previewHeading} focusVariant={focusRow} />
    </div>
    {batchOpen && <VariantListDialog draft={draft} basePrice={basePrice} close={() => setBatchOpen(false)}
      onDirty={onListDirty} add={addBatch} />}
    {confirmation && <CatalogDialog title={"preset" in confirmation ? "Заменить параметры?" : "Удалить параметр?"} close={() => setConfirmation(undefined)}>
      <p>{"preset" in confirmation ? "Текущие параметры и введённые варианты будут заменены." : "Значения этого параметра будут удалены из вариантов."}</p>
      <div className={`${styles.actions} ${styles.dialogActions}`}>
        <button type="button" className="secondary-button" onClick={() => setConfirmation(undefined)}>Отмена</button>
        <button type="button" className="primary-button" onClick={() => {
          if ("preset" in confirmation) applyPreset(confirmation.preset);
          else removeOption(confirmation.option);
          setConfirmation(undefined);
        }}>{"preset" in confirmation ? "Заменить" : "Удалить параметр"}</button>
      </div>
    </CatalogDialog>}
  </section>;
}

function DraftInput({ label, value, maxLength, update, error, inputMode }: {
  label: string;
  value: string;
  maxLength: number;
  update: (value: string) => void;
  error?: string;
  inputMode?: "decimal";
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return <div className={styles.field}>
    <label htmlFor={id}>{label}</label>
    <input id={id} className="control" value={value} maxLength={maxLength} inputMode={inputMode} aria-invalid={!!error || undefined}
      aria-describedby={error ? errorId : undefined} onChange={event => update(event.target.value)} />
    {error && <span className={styles.error} id={errorId}>{error}</span>}
  </div>;
}
