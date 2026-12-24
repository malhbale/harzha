"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, Ref } from "react";
import type { ProductVariant } from "@/entities/product";
import type { Listing } from "@/entities/seller";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { CatalogDialog } from "./product-detail";
import { ProductOptionsEditor } from "./product-options";
import { optionsDraft, optionsFormData, validateOptions } from "./product-options-model";
import { appendProductPhotos, ProductPhotos } from "./product-photos";
import type { PhotoChanges } from "./product-photos";
import { ProductProperties, type PropertyDraft } from "./product-properties";
import styles from "./inventory.module.css";

type Props = {
  item: Listing | null;
  currentCategory?: string;
  categories: string[];
  busy: boolean;
  error?: string;
  cancel: () => void;
  save: (form: FormData) => Promise<void>;
  onProductDirty: (value: boolean) => void;
};

type ClothingVariant = ProductVariant & { price: string };

const EMPTY_VARIANT: ClothingVariant = { id: "first", color: "", size: "", inStock: true, price: "" };
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const NON_BLANK = ".*\\S.*";
const PRICE = "\\s*(?=[0-9.,]*[1-9])[0-9]{1,8}(?:[.,][0-9]{1,2})?\\s*";

export function ProductEditor({ item, currentCategory = "", categories, busy, error, cancel, save, onProductDirty }: Props) {
  const legacy = !!item && item.options === undefined;
  const configured = !!item?.options?.length;
  const [productMode, setProductMode] = useState<"simple" | "clothing" | "options">(legacy ? "clothing" : configured ? "options" : "simple");
  const [simpleStock, setSimpleStock] = useState(legacy || configured ? undefined : item?.variants[0]?.inStock ?? true);
  const [variants, setVariants] = useState(() => legacy && item.variants.length
    ? item.variants.map(variant => ({ ...variant, price: variant.priceKopecks === undefined ? "" : String(variant.priceKopecks / 100) }))
    : legacy ? [EMPTY_VARIANT] : []);
  const [choices, setChoices] = useState(() => configured ? optionsDraft(item, true) : undefined);
  const [validationRequest, setValidationRequest] = useState(0);
  const [title, setTitle] = useState(item?.title ?? "");
  const [basePrice, setBasePrice] = useState(item ? String(item.priceKopecks / 100) : "");
  const [properties, setProperties] = useState<PropertyDraft[]>(() => (item?.attributes ?? [])
    .map((property, key) => ({ ...property, key })));
  const [draft, setDraft] = useState(item?.draft ?? true);
  const [photos, setPhotos] = useState<PhotoChanges>({
    gallery: item?.gallery?.map(url => ({ url })) ?? [],
  });
  const [dirty, setDirty] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmSimple, setConfirmSimple] = useState(false);
  const [missingMain, setMissingMain] = useState(false);
  const [categoryChoice, setCategoryChoice] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const saveError = useRef<HTMLDivElement>(null);
  const editorFooter = useRef<HTMLDivElement>(null);
  const categorySelect = useRef<HTMLSelectElement>(null);
  const variantList = useRef<HTMLDivElement>(null);
  const stockInput = useRef<HTMLInputElement>(null);
  const nextVariant = useRef(0);
  const nextChoice = useRef(0);
  const focusVariant = useRef<number | null>(null);
  const focusStock = useRef(false);
  const focusOptions = useRef(false);
  const selectedCategory = categoryChoice ?? currentCategory;
  const categoryUnavailable = !!selectedCategory && !categories.includes(selectedCategory);
  const simple = productMode === "simple";
  const inStock = simpleStock ?? true;
  const canRemoveOptions = (!legacy && !configured) || item?.variants.length === 1;
  const optionsValidation = choices && validateOptions(choices, properties);

  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    if (!error || busy) return;
    saveError.current?.focus({ preventScroll: true });
    editorFooter.current?.scrollIntoView({ block: "end", inline: "nearest", behavior: "instant" });
  }, [busy, error]);

  useEffect(() => {
    if (focusStock.current) {
      focusStock.current = false;
      stockInput.current?.focus();
    }
    if (focusOptions.current) {
      focusOptions.current = false;
      document.getElementById("product-options-title")?.focus();
    }
    if (focusVariant.current === null) return;
    const field = variantList.current?.children[focusVariant.current]?.querySelector<HTMLInputElement>("input[name=color]");
    focusVariant.current = null;
    field?.focus();
  }, [productMode, variants]);

  useEffect(() => {
    onProductDirty(dirty);
  }, [dirty, onProductDirty]);

  useEffect(() => () => onProductDirty(false), [onProductDirty]);

  function exitEditor() {
    if (busy) return;
    if (dirty) setConfirmLeave(true);
    else cancel();
  }

  function updateVariant(index: number, patch: Partial<ClothingVariant>) {
    setVariants(previous => previous.map((entry, position) => position === index ? { ...entry, ...patch } : entry));
  }

  function enableOptions() {
    setDirty(true);
    if (legacy) {
      focusVariant.current = 0;
      setProductMode("clothing");
      return;
    }
    if (!choices) setChoices(optionsDraft(null, inStock));
    focusOptions.current = true;
    setProductMode("options");
  }

  function disableOptions() {
    setSimpleStock(previous => previous ?? (legacy ? variants[0]?.inStock : choices?.variants[0]?.inStock) ?? true);
    focusStock.current = true;
    setDirty(true);
    setProductMode("simple");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (categoryUnavailable) {
      categorySelect.current?.focus();
      return;
    }
    if (productMode === "options" && !optionsValidation?.valid) {
      setValidationRequest(value => value + 1);
      return;
    }
    if (!photos.main && !item?.image) {
      setMissingMain(true);
      return;
    }
    const form = new FormData(event.currentTarget);
    form.set("productMode", productMode);
    form.set("attributes", JSON.stringify(properties.map(({ name, value, unit }) => ({
      name: name.trim(), value: value.trim(), unit: unit?.trim() || undefined,
    }))));
    if (simple) {
      if (inStock) form.set("stock", "0");
      if ((legacy || configured) && item && canRemoveOptions) form.set("convertVariantId", item.variants[0].id);
    }
    if (productMode === "options" && choices) optionsFormData(form, choices);
    if (item) {
      form.set("originalCategory", currentCategory);
      form.set("revision", item.revision ?? "");
    }
    if (selectedCategory) form.set("existingCategory", "true");
    appendProductPhotos(form, photos, item?.gallery ?? []);
    void save(form);
  }

  return <>
  <form className={styles.editor} onSubmit={submit} onChange={() => setDirty(true)} aria-labelledby="product-editor-title">
    <div className={styles.editorHeading}>
      <button type="button" className="option" disabled={busy} onClick={exitEditor}>
        <Icon name="left" size={18} /> К товарам
      </button>
      <h2 id="product-editor-title" ref={heading} tabIndex={-1}>{item ? "Редактирование товара" : "Новый товар"}</h2>
    </div>

    <fieldset className={styles.editorFields} disabled={busy}>
      <div className={styles.editorGrid}>
        <section className={styles.panel} aria-labelledby="product-details-title">
          <h3 id="product-details-title">О товаре</h3>
          <div className={styles.fields}>
            <label>Название
              <input className="control" name="title" value={title} onChange={event => setTitle(event.target.value)}
                maxLength={100} pattern={NON_BLANK} required />
            </label>
            <label>Цена, ₽
              <input className="control" name="price" inputMode="decimal" value={basePrice} onChange={event => setBasePrice(event.target.value)}
                pattern={PRICE} title="Укажите цену в рублях, например 850 или 850,50" required />
            </label>
            <CategoryField selected={selectedCategory} categories={categories} unavailable={categoryUnavailable}
              selectRef={categorySelect} onSelect={value => setCategoryChoice(value === currentCategory && value ? undefined : value)} />
            <label>Описание
              <textarea className="control" name="description" rows={4} maxLength={1500} placeholder="Необязательно" defaultValue={item?.description} />
            </label>
          </div>
        </section>

        <ProductPhotos image={item?.image} photos={photos} setPhotos={next => {
          setPhotos(next);
          setDirty(true);
          if (next.main) setMissingMain(false);
        }} missingMain={missingMain} />
      </div>

      {productMode === "options" && choices && optionsValidation ? <ProductOptionsEditor
        draft={choices} onChange={value => { setChoices(value); setDirty(true); }} validation={optionsValidation}
        validationRequest={validationRequest} presets={!configured} title={title} sku={item?.sku ?? ""} basePrice={basePrice}
        newKey={type => `${type}-${nextChoice.current++}`}
        removeOptions={canRemoveOptions ? () => configured ? setConfirmSimple(true) : disableOptions() : undefined} />
      : <section className={styles.panel} aria-labelledby="product-stock-title">
        <h3 id="product-stock-title">Наличие</h3>
        {simple ? <>
          <label className={styles.stock}>
            <input ref={stockInput} type="checkbox" checked={inStock} onChange={event => setSimpleStock(event.target.checked)} /> В наличии
          </label>
          {legacy && <p className={styles.hint}>После сохранения цвет и размер исчезнут из карточки товара.
            {!!variants[0]?.price.trim() && " Будет действовать основная цена товара."}</p>}
          {configured && <p className={styles.hint}>После сохранения покупатель сможет заказать товар без выбора. Для сохранённых корзин потребуется добавить товар снова.</p>}
          {!configured && choices && <p className={styles.hint}>Введённые варианты можно вернуть до сохранения товара.</p>}
          <button type="button" className="option" onClick={enableOptions}>
            <Icon name="plus" size={18} /> {legacy ? "Вернуть цвет и размер" : "Добавить варианты"}
          </button>
        </> : <>
          <p className={styles.hint}>Добавьте вариант для каждого сочетания цвета и размера, которое есть у товара.</p>
          <div className={styles.variants} ref={variantList}>
            {variants.map((variant, index) => <fieldset className={styles.variant} key={variant.id}>
              <legend>Вариант {index + 1}</legend>
              <div className={styles.variantFields}>
                <label>Цвет
                  <input className="control" name="color" value={variant.color ?? ""} maxLength={40} pattern={NON_BLANK} required
                    onChange={event => updateVariant(index, { color: event.target.value })} />
                </label>
                <label>Размер
                  <input className="control" name="size" value={variant.size ?? ""} maxLength={24} pattern={NON_BLANK} required
                    onChange={event => updateVariant(index, { size: event.target.value })} />
                </label>
                <SwatchField swatch={variant.swatch} variant={index + 1} onChange={swatch => updateVariant(index, { swatch })} />
                <label>Цена варианта, ₽ (необязательно)
                  <input className="control" name="variantPrice" inputMode="decimal" value={variant.price} pattern={PRICE}
                    title="Укажите цену в рублях, например 850 или 850,50"
                    onChange={event => updateVariant(index, { price: event.target.value })} />
                </label>
              </div>
              <div className={styles.variantActions}>
                <label className={styles.stock}>
                  <input type="checkbox" name="stock" value={index} checked={variant.inStock}
                    onChange={event => updateVariant(index, { inStock: event.target.checked })} /> В наличии
                </label>
                {variants.length > 1 && <button type="button" className={`icon-button ${styles.danger}`}
                  onClick={() => {
                    focusVariant.current = Math.min(index, variants.length - 2);
                    setDirty(true);
                    setVariants(variants.filter(entry => entry.id !== variant.id));
                  }}
                  aria-label={`Удалить вариант ${index + 1}`} title="Удалить вариант"><Icon name="trash" size={18} /></button>}
              </div>
            </fieldset>)}
          </div>
          <button type="button" className="option" disabled={variants.length >= 100}
            onClick={() => {
              focusVariant.current = variants.length;
              setDirty(true);
              setVariants([...variants, { ...EMPTY_VARIANT, id: `new-${nextVariant.current++}` }]);
            }}>
            <Icon name="plus" size={18} /> Добавить вариант
          </button>
          {variants.length >= 100 && <p className={styles.hint}>Добавлено 100 вариантов. Удалите один, чтобы добавить новый.</p>}
          {canRemoveOptions && <button type="button" className="option" onClick={disableOptions}>Оставить товар без вариантов</button>}
        </>}
      </section>}

      <ProductProperties properties={properties} onChange={next => {
        setProperties(next);
        setDirty(true);
      }} />

      <section className={styles.panel}>
        <fieldset className={styles.visibility}>
          <legend>Видимость товара</legend>
          <div className={styles.visibilityChoices}>
            <label className={styles.visibilityChoice}>
              <input type="radio" name="draft" value="true" checked={draft} onChange={() => setDraft(true)} />
              <span><strong>Черновик</strong><small>Товар виден только вам.</small></span>
            </label>
            <label className={styles.visibilityChoice}>
              <input type="radio" name="draft" value="false" checked={!draft} onChange={() => setDraft(false)} />
              <span><strong>Показывать на витрине</strong><small>Товар виден покупателям, когда витрина опубликована.</small></span>
            </label>
          </div>
        </fieldset>
      </section>
      <div ref={editorFooter} className={styles.editorFooter}>
        {error && <div id="product-save-error" ref={saveError} tabIndex={-1} className={styles.categoryName}><Feedback error={error} /></div>}
        <div className={styles.formActions}>
          <button type="submit" className="primary-button" disabled={busy} aria-busy={busy}
            aria-describedby={error ? "product-save-error" : undefined}>
            {busy ? "Сохраняем…" : "Сохранить товар"}
          </button>
          <button type="button" className="secondary-button" onClick={exitEditor}>Отмена</button>
        </div>
      </div>
    </fieldset>
  </form>
  {confirmLeave && <CatalogDialog title="Выйти из редактора?" close={() => setConfirmLeave(false)}>
    <p>Введённые изменения пропадут.</p>
    <div className={`${styles.formActions} ${styles.leaveActions}`}>
      <button type="button" className="primary-button" onClick={() => setConfirmLeave(false)}>Продолжить редактирование</button>
      <button type="button" className={`secondary-button ${styles.danger}`} onClick={cancel}>Выйти без сохранения</button>
    </div>
  </CatalogDialog>}
  {confirmSimple && <CatalogDialog title="Оставить товар без вариантов?" close={() => setConfirmSimple(false)}>
    <p>После сохранения параметры выбора и цена сочетания пропадут. Позиция изменится, и покупателю нужно будет заново добавить товар в корзину.</p>
    <div className={`${styles.formActions} ${styles.leaveActions}`}>
      <button type="button" className="secondary-button" onClick={() => setConfirmSimple(false)}>Отмена</button>
      <button type="button" className="primary-button" onClick={() => { setConfirmSimple(false); disableOptions(); }}>Убрать варианты</button>
    </div>
  </CatalogDialog>}
  </>;
}

function CategoryField({ selected, categories, unavailable, selectRef, onSelect }: {
  selected: string;
  categories: string[];
  unavailable: boolean;
  selectRef: Ref<HTMLSelectElement>;
  onSelect: (value: string) => void;
}) {
  const hasChoices = categories.length > 0 || unavailable;
  const [custom, setCustom] = useState("");

  return <>
    {hasChoices && <>
      <label>Категория
        <select ref={selectRef} className="control" name={selected && !unavailable ? "category" : undefined}
          value={selected} aria-invalid={unavailable || undefined}
          aria-describedby={unavailable ? "product-category-error" : undefined}
          onChange={event => onSelect(event.target.value)}>
          <option value="">Новая категория</option>
          {unavailable && <option value={selected} disabled>Категория недоступна</option>}
          {categories.map(category => <option key={category} value={category}>{category}</option>)}
        </select>
      </label>
      {unavailable
        ? <div id="product-category-error" className={styles.categoryName}>
          <Feedback error={`Категория «${selected}» больше недоступна. Выберите другую или введите новую.`} />
        </div>
        : selected.length > 15 && <p className={`${styles.hint} ${styles.categoryName}`} aria-hidden="true">{selected}</p>}
    </>}
    {!selected && <label>{hasChoices ? "Название новой категории" : "Категория"}
      <input className="control" name="category" maxLength={48} pattern={NON_BLANK} required value={custom}
        onChange={event => setCustom(event.target.value)} />
    </label>}
  </>;
}

function SwatchField({ swatch = "", variant, onChange }: { swatch?: string; variant: number; onChange: (value: string) => void }) {
  const valid = HEX_COLOR.test(swatch);
  return <div className={styles.swatch}>
    <label>Образец цвета (HEX, необязательно)
      <input className="control" name="swatch" value={swatch} placeholder="#E9DED0"
        aria-invalid={!!swatch && !valid} aria-describedby={swatch && !valid ? `swatch-error-${variant}` : undefined}
        maxLength={7} pattern="#[0-9A-Fa-f]{6}" title="Введите # и шесть цифр или букв от A до F"
        onChange={event => onChange(event.target.value)} autoCapitalize="characters" spellCheck={false} />
    </label>
    <input className="control" type="color" value={valid ? swatch : "#e9ded0"}
      onChange={event => onChange(event.target.value.toUpperCase())} aria-label={`Выбрать образец цвета для варианта ${variant}`} />
    {swatch && !valid && <small id={`swatch-error-${variant}`} role="alert">Введите # и шесть цифр или букв A–F.</small>}
  </div>;
}
