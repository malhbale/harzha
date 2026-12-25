import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/shared/ui/icon";
import { CatalogDialog } from "./product-detail";
import {
  hasColorOption, MAX_COMBINATIONS, MAX_OPTIONS, newCombination, templates,
  type CombinationDraft, type OptionDraft, type OptionsDraft, type Template, type validateOptions,
} from "./product-options-model";
import { ProductOptionsPreview } from "./product-options-preview";
import styles from "./product-options.module.css";
import inventoryStyles from "./inventory.module.css";

type Confirmation = { template: Template } | { option: number };

function focusDraftField(field?: HTMLElement | null, block: ScrollLogicalPosition = "center") {
  const disclosure = field?.closest("details");
  if (disclosure) disclosure.open = true;
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block, inline: "nearest", behavior: "instant" });
}

export function ProductOptionsEditor({ draft, onChange, validation, validationRequest, presets, title, sku, basePrice, removeOptions, newKey }: {
  draft: OptionsDraft;
  onChange: (draft: OptionsDraft) => void;
  validation: ReturnType<typeof validateOptions>;
  validationRequest: number;
  presets: boolean;
  title: string;
  sku: string;
  basePrice: string;
  removeOptions?: () => void;
  newKey: (type: "option" | "variant") => string;
}) {
  const [selected, select] = useState(draft.variants[0].key);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const section = useRef<HTMLElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const focusKey = useRef<string>(null);
  const lastValidation = useRef(validationRequest);
  const { options, variants } = draft;
  const showErrors = validationRequest > 0;
  const showSwatch = hasColorOption(options);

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

  function applyTemplate(template: Template) {
    const nextOptions = templates[template].map(option => ({ ...option, key: newKey("option") }));
    const row = newCombination(newKey("variant"), nextOptions.length, variants[0].inStock);
    focusKey.current = nextOptions[0].key;
    select(row.key);
    onChange({ options: nextOptions, variants: [row] });
  }

  function chooseTemplate(template: Template) {
    const hasInput = options.some(option => option.name.trim() || option.unit.trim()) ||
      variants.length > 1 || variants.some(variant => variant.price.trim() || variant.swatch.trim() || variant.values.some(value => value.trim()));
    if (hasInput) setConfirmation({ template });
    else applyTemplate(template);
  }

  function addVariant(index?: number) {
    const key = newKey("variant");
    focusKey.current = key;
    const next = [...variants];
    if (index === undefined) next.push(newCombination(key, options.length));
    else next.splice(index + 1, 0, { ...variants[index], key, values: [...variants[index].values] });
    select(key);
    onChange({ options, variants: next });
  }

  function removeVariant(index: number) {
    const next = variants.filter((_, position) => position !== index);
    focusKey.current = next[Math.min(index, next.length - 1)].key;
    if (variants[index].key === selected) select(focusKey.current);
    onChange({ options, variants: next });
  }

  return <section ref={section} className={inventoryStyles.panel} aria-labelledby="product-options-title">
    <h3 id="product-options-title" tabIndex={-1}>Что выбирает покупатель?</h3>
    <div className={styles.editor}>
      <details className={styles.axes} open={presets}>
        <summary className={inventoryStyles.disclosureLabel}>
          <span>Параметры выбора <small>{options.flatMap(option => option.name.trim() || []).join(" · ")}</small></span>
          <Icon name="down" size={18} />
        </summary>
        <div className={styles.section}>
          {presets && <>
            <p className={styles.hint}>Начните с шаблона или задайте до четырёх своих параметров.</p>
            <div role="group" aria-label="Шаблоны параметров" className={styles.actions}>
              {(Object.keys(templates) as Template[]).map(template => <button key={template} type="button" className="option"
                onClick={() => chooseTemplate(template)}>{template}</button>)}
            </div>
          </>}
          <div className={styles.rows}>
            {options.map((option, index) => <fieldset className={styles.row} key={option.key} data-draft-row={option.key}>
              <legend>Параметр {index + 1}</legend>
              <div className={styles.grid}>
                <DraftInput label="Название параметра" value={option.name} maxLength={40}
                  update={name => updateOption(index, { name })} error={showErrors ? validation.fields[index] : undefined} />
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
      <ProductOptionsPreview draft={draft} selected={selected} select={select} title={title} sku={sku} basePrice={basePrice}
        heading={previewHeading} focusVariant={focusRow} />
      <div className={`${styles.section} ${styles.variantSection}`}>
        <h4>Сочетания</h4>
        <p className={styles.hint}>Без своей цены вариант продаётся по цене товара.</p>
        <div className={styles.rows}>
          {variants.map((variant, index) => {
            const issues = validation.rows[index];
            return <fieldset className={styles.row} key={variant.key} data-draft-row={variant.key}>
              <legend>Вариант {index + 1}</legend>
              <div className={styles.grid}>
                {options.map((option, position) => <DraftInput key={option.key} label={option.name.trim() || `Значение параметра ${position + 1}`}
                  value={variant.values[position]} maxLength={64}
                  error={(showErrors ? issues.values[position] : undefined) ?? (position === 0 ? issues.duplicate : undefined)}
                  update={value => updateVariant(index, { values: variant.values.map((current, column) => column === position ? value : current) })} />)}
                <DraftInput label="Цена варианта, ₽ (необязательно)" value={variant.price} maxLength={14} inputMode="decimal"
                  error={issues.price} update={price => updateVariant(index, { price })} />
                {showSwatch && <DraftInput label="Образец цвета HEX (необязательно)" value={variant.swatch} maxLength={7}
                  error={issues.swatch} update={swatch => updateVariant(index, { swatch })} />}
              </div>
              <div className={styles.actions}>
                <label className={inventoryStyles.stock}><input type="checkbox" checked={variant.inStock}
                  onChange={event => updateVariant(index, { inStock: event.target.checked })} /> В наличии</label>
                <button type="button" className="option" onClick={() => { select(variant.key); focusDraftField(previewHeading.current, "start"); }}
                  aria-label={`Сверить вариант ${index + 1}`}>Сверить</button>
                <button type="button" className="icon-button" disabled={variants.length >= MAX_COMBINATIONS} onClick={() => addVariant(index)}
                  aria-label={`Копировать вариант ${index + 1}`} title="Копировать вариант"><Icon name="copy" size={18} /></button>
                {variants.length > 1 && <button type="button" className={`icon-button ${inventoryStyles.danger}`} onClick={() => removeVariant(index)}
                  aria-label={`Удалить вариант ${index + 1}`} title="Удалить вариант"><Icon name="trash" size={18} /></button>}
              </div>
            </fieldset>;
          })}
        </div>
        <button type="button" className="option" disabled={variants.length >= MAX_COMBINATIONS} onClick={() => addVariant()}>
          <Icon name="plus" size={18} /> Добавить вариант
        </button>
        {variants.length >= MAX_COMBINATIONS && <p className={styles.hint}>Достигнут предел в 100 вариантов.</p>}
        {removeOptions && <button type="button" className="option" onClick={removeOptions}>Оставить товар без вариантов</button>}
      </div>
    </div>
    {confirmation && <CatalogDialog title={"template" in confirmation ? "Заменить параметры?" : "Удалить параметр?"} close={() => setConfirmation(undefined)}>
      <p>{"template" in confirmation ? "Шаблон заменит текущие параметры и сочетания в редакторе." : "Значения этого параметра будут удалены из сочетаний в редакторе."}</p>
      <div className={`${styles.actions} ${styles.dialogActions}`}>
        <button type="button" className="secondary-button" onClick={() => setConfirmation(undefined)}>Отмена</button>
        <button type="button" className="primary-button" onClick={() => {
          if ("template" in confirmation) applyTemplate(confirmation.template);
          else removeOption(confirmation.option);
          setConfirmation(undefined);
        }}>{"template" in confirmation ? "Заменить" : "Удалить параметр"}</button>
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
