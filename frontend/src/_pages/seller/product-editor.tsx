"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, Ref } from "react";
import type { ProductVariant } from "@/entities/product";
import type { Listing } from "@/entities/seller";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { appendProductPhotos, ProductPhotos } from "./product-photos";
import type { PhotoChanges } from "./product-photos";
import styles from "./inventory.module.css";

type Props = {
  item: Listing | null;
  currentCategory?: string;
  categories: string[];
  busy: boolean;
  error?: string;
  cancel: () => void;
  save: (form: FormData) => Promise<void>;
};

const EMPTY_VARIANT: ProductVariant = { id: "first", color: "", size: "", inStock: true };
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function ProductEditor({ item, currentCategory = "", categories, busy, error, cancel, save }: Props) {
  const [variants, setVariants] = useState(item?.variants.length ? item.variants : [EMPTY_VARIANT]);
  const [draft, setDraft] = useState(item?.draft ?? true);
  const [photos, setPhotos] = useState<PhotoChanges>({
    gallery: item?.gallery?.map(url => ({ url })) ?? [],
  });
  const [missingMain, setMissingMain] = useState(false);
  const [categoryChoice, setCategoryChoice] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const categorySelect = useRef<HTMLSelectElement>(null);
  const variantList = useRef<HTMLDivElement>(null);
  const nextVariant = useRef(0);
  const focusVariant = useRef<number | null>(null);
  const selectedCategory = categoryChoice ?? currentCategory;
  const categoryUnavailable = !!selectedCategory && !categories.includes(selectedCategory);

  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    if (error && !busy) saveButton.current?.focus();
  }, [busy, error]);

  useEffect(() => {
    if (focusVariant.current === null) return;
    const field = variantList.current?.children[focusVariant.current]?.querySelector<HTMLInputElement>("input[name=color]");
    focusVariant.current = null;
    field?.focus();
  }, [variants]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (categoryUnavailable) {
      categorySelect.current?.focus();
      return;
    }
    if (!photos.main && !item?.image) {
      setMissingMain(true);
      return;
    }
    const form = new FormData(event.currentTarget);
    if (variants.length === 1) {
      if (!String(form.get("color") ?? "").trim()) form.set("color", "Основной");
      if (!String(form.get("size") ?? "").trim()) form.set("size", "Единый");
    }
    if (item) form.set("originalCategory", currentCategory);
    if (selectedCategory) form.set("existingCategory", "true");
    appendProductPhotos(form, photos, item?.gallery ?? []);
    void save(form);
  }

  return <form className={styles.editor} onSubmit={submit} aria-labelledby="product-editor-title">
    <div className={styles.editorHeading}>
      <button type="button" className="option" disabled={busy} onClick={cancel}>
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
              <input className="control" name="title" placeholder="Льняная рубашка" defaultValue={item?.title} maxLength={100} required />
            </label>
            <label>Цена, ₽
              <input className="control" name="price" placeholder="3900" inputMode="decimal" defaultValue={item ? item.priceKopecks / 100 : ""} required />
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
          if (next.main) setMissingMain(false);
        }} missingMain={missingMain} />
      </div>

      <section className={styles.panel} aria-labelledby="product-variants-title">
        <h3 id="product-variants-title">Варианты товара</h3>
        <p className={styles.hint}>Добавьте отдельный вариант для каждого сочетания цвета и размера. Для одного варианта можно оставить поля пустыми — на витрине появятся «Основной» и «Единый».</p>
        <div className={styles.variants} ref={variantList}>
          {variants.map((variant, index) => <fieldset className={styles.variant} key={variant.id}>
            <legend>Вариант {index + 1}</legend>
            <div className={styles.variantFields}>
              <label>Цвет
                <input className="control" name="color" placeholder="Например, белый" defaultValue={variant.color} maxLength={40} required={variants.length > 1} />
              </label>
              <label>Размер
                <input className="control" name="size" placeholder="Например, M" defaultValue={variant.size} maxLength={24} required={variants.length > 1} />
              </label>
              <SwatchField initial={variant.swatch} variant={index + 1} />
            </div>
            <div className={styles.variantActions}>
              <label className={styles.stock}>
                <input type="checkbox" name="stock" value={index} defaultChecked={variant.inStock} /> В наличии
              </label>
              {variants.length > 1 && <button type="button" className={`icon-button ${styles.danger}`}
                onClick={() => {
                  focusVariant.current = Math.min(index, variants.length - 2);
                  setVariants(variants.filter(entry => entry.id !== variant.id));
                }}
                aria-label={`Удалить вариант ${index + 1}`} title="Удалить вариант"><Icon name="trash" size={18} /></button>}
            </div>
          </fieldset>)}
        </div>
        <button type="button" className="option" disabled={variants.length >= 100}
          onClick={() => {
            focusVariant.current = variants.length;
            setVariants([...variants, { ...EMPTY_VARIANT, id: `new-${nextVariant.current++}` }]);
          }}>
          <Icon name="plus" size={18} /> Добавить вариант
        </button>
        {variants.length >= 100 && <p className={styles.hint}>Добавлено 100 вариантов. Удалите один, чтобы добавить новый.</p>}
      </section>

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
      <div className={styles.editorFooter}>
        {error && <div id="product-save-error"><Feedback error={error} /></div>}
        <div className={styles.formActions}>
          <button ref={saveButton} type="submit" className="primary-button" disabled={busy} aria-busy={busy}
            aria-describedby={error ? "product-save-error" : undefined}>
            {busy ? "Сохраняем…" : "Сохранить товар"}
          </button>
          <button type="button" className="secondary-button" onClick={cancel}>Отмена</button>
        </div>
      </div>
    </fieldset>
  </form>;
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
          <option value="">Новая</option>
          {unavailable && <option value={selected} disabled>Выберите</option>}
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
      <input className="control" name="category" placeholder="Рубашки" maxLength={48} required value={custom}
        onChange={event => setCustom(event.target.value)} />
    </label>}
  </>;
}

function SwatchField({ initial = "", variant }: { initial?: string; variant: number }) {
  const [swatch, setSwatch] = useState(initial);
  const valid = HEX_COLOR.test(swatch);
  return <div className={styles.swatch}>
    <label>Образец цвета (HEX)
      <input className="control" name="swatch" value={swatch} placeholder="#E9DED0"
        aria-invalid={!!swatch && !valid} aria-describedby={swatch && !valid ? `swatch-error-${variant}` : undefined}
        maxLength={7} pattern="#[0-9A-Fa-f]{6}" title="Введите # и шесть цифр или букв от A до F"
        onChange={event => setSwatch(event.target.value)} autoCapitalize="characters" spellCheck={false} />
    </label>
    <input className="control" type="color" value={valid ? swatch : "#e9ded0"}
      onChange={event => setSwatch(event.target.value.toUpperCase())} aria-label={`Выбрать образец цвета для варианта ${variant}`} />
    {swatch && !valid && <small id={`swatch-error-${variant}`} role="alert">Введите # и шесть цифр или букв A–F.</small>}
  </div>;
}
