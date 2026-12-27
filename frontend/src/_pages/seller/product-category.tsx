import { useLayoutEffect, useRef } from "react";
import { Icon } from "@/shared/ui/icon";
import { categoryStatus, type CategoryDraft, type CategoryRef } from "./product-form";
import styles from "./inventory.module.css";

type Props = {
  draft: CategoryDraft;
  categories: CategoryRef[];
  checked: boolean;
  onChange: (draft: CategoryDraft) => void;
};

export function ProductCategory({ draft, categories, checked, onChange }: Props) {
  const field = useRef<HTMLDivElement>(null);
  const { create, custom, selected } = draft;
  const focusOnSwitch = useRef(false);
  const { error, duplicate } = categoryStatus(draft, categories, checked);
  const describedBy = error ? "product-category-error" : create ? "product-category-note" : undefined;
  const selectedName = !create && !error ? selected?.name ?? "" : "";
  useLayoutEffect(() => {
    if (!focusOnSwitch.current) return;
    focusOnSwitch.current = false;
    field.current?.querySelector<HTMLElement>("input, select")?.focus();
  }, [create]);

  function switchMode(next: CategoryDraft) {
    focusOnSwitch.current = true;
    onChange(next);
  }

  return <div ref={field} className={styles.field}>
    <div className={styles.categoryLabel}>
      <label htmlFor="product-category">{create ? "Название новой категории" : "Категория"}</label>
      {(!create || categories.length > 0) && <button type="button" className={styles.categorySwitch}
        onClick={() => switchMode({ ...draft, create: !create })}>
        {create ? "Выбрать из списка" : <><Icon name="plus" size={16} /> Создать категорию</>}
      </button>}
    </div>
    {create ? <input id="product-category" name="category" className="control" required maxLength={48}
      ref={input => { input?.setCustomValidity(error ?? ""); }} placeholder="Например, книги" value={custom}
      enterKeyHint="done" pattern=".*\S.*" aria-invalid={!!error || undefined} aria-describedby={describedBy}
      onChange={event => onChange({ ...draft, custom: event.target.value })} onKeyDown={event => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        if (event.currentTarget.reportValidity()) event.currentTarget.blur();
      }} />
      : <div className={`control ${styles.categoryPicker}`} data-error={!!error}>
        <span aria-hidden="true">{selectedName || "Выберите категорию"}</span>
        <Icon name="down" size={18} />
        <select id="product-category" required name="category" value={selectedName}
          aria-invalid={!!error || undefined} aria-describedby={describedBy}
          onChange={event => onChange({ ...draft, selected: categories.find(category => category.name === event.target.value) })}>
          <option value="" disabled>Выберите категорию</option>
          {categories.map(category => <option key={category.id} value={category.name}>{category.name}</option>)}
        </select>
      </div>}
    {error && <p className={styles.fieldError} id="product-category-error">{error}</p>}
    {duplicate && <button type="button" className={styles.categorySwitch}
      onClick={() => switchMode({ ...draft, create: false, selected: duplicate })}>Выбрать «{duplicate.name}»</button>}
    {create && !error && <p className={styles.hint} id="product-category-note">Сохраним категорию вместе с товаром.</p>}
  </div>;
}
