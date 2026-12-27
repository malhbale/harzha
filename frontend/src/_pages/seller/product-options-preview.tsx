import { useState, type Ref } from "react";
import { formatOrderLine } from "@/features/checkout";
import { formatCompactRubles, parsePrice } from "@/shared/lib/money";
import { choiceLabel, propertyValue } from "@/shared/model/product";
import { draftValues, optionValueNames, type OptionsDraft } from "./product-options-model";
import styles from "./product-options.module.css";

const views = ["Карточка", "Фильтр", "Сообщение"] as const;

export function ProductOptionsPreview({ draft, selected, select, title, sku, basePrice, heading, focusVariant }: {
  draft: OptionsDraft;
  selected: string;
  select: (key: string) => void;
  title: string;
  sku: string;
  basePrice: string;
  heading: Ref<HTMLHeadingElement>;
  focusVariant: (key: string) => void;
}) {
  const [view, setView] = useState<(typeof views)[number]>("Карточка");
  const index = Math.max(0, draft.variants.findIndex(row => row.key === selected));
  const variant = draft.variants[index];
  const names = optionValueNames(draft);
  const values = draftValues(draft.options, variant, names);
  const selection = choiceLabel(values);
  const variantPrice = variant.price.trim();
  const price = parsePrice(variantPrice || basePrice);
  const stock = variant.inStock ? "В наличии" : "Нет в наличии";
  const name = title.trim() || "Название товара";
  const ready = values.length === draft.options.length;

  return <section className={styles.preview} aria-labelledby="option-preview-title">
    <h4 id="option-preview-title" ref={heading} tabIndex={-1}>Как увидит покупатель</h4>
    <div className={styles.previewChoice}>
      <div className={styles.field}>
        <label htmlFor="options-preview-variant">Вариант для сверки</label>
        <select id="options-preview-variant" className="control" value={variant.key} onChange={event => select(event.target.value)}>
          {draft.variants.map((row, position) => {
            const label = choiceLabel(draftValues(draft.options, row, names));
            return <option key={row.key} value={row.key}>Вариант {position + 1}{label && ` — ${label}`}</option>;
          })}
        </select>
      </div>
      <button type="button" className="option" onClick={() => focusVariant(variant.key)}>К варианту {index + 1}</button>
    </div>
    <div role="group" aria-label="Вид сверки" className={`${styles.actions} ${styles.previewViews}`}>
      {views.map(label => <button key={label} type="button" className="option" aria-pressed={view === label}
        aria-controls="option-preview-content" onClick={() => setView(label)}>{label}</button>)}
    </div>
    <div id="option-preview-content">
      <div className={styles.previewContent} key={JSON.stringify([view, variant.key, selection, view === "Фильтр" ? "" : name, price, stock])}>
        {view === "Карточка" && <strong>{name}</strong>}
        {view === "Фильтр" && variant.inStock && values.length > 0 && <dl className={styles.previewValues}>
          {values.map((field, index) => <div key={index}><dt>{field.name}</dt><dd>{propertyValue(field)}</dd></div>)}
        </dl>}
        {view === "Фильтр" && <p className={styles.hint}>
          {variant.inStock ? "Фильтры зависят от ассортимента. Группа с одним значением может быть скрыта."
            : "Этот вариант не добавит значения в фильтры, пока его нет в наличии."}
        </p>}
        {view === "Карточка" && selection && <p>{choiceLabel(values, " · ")}</p>}
        {!ready && <p className={styles.hint}>Заполните названия параметров и значения выбранного варианта.</p>}
        {view === "Сообщение" && ready && price !== undefined && <p className={styles.message}>
          {formatOrderLine(name, sku, selection, 1, price)}
        </p>}
        {view === "Сообщение" && !sku && <p className={styles.hint}>Артикул появится после сохранения товара.</p>}
        <p className={styles.previewMeta}>
          {price === undefined ? <span>{variantPrice ? "Проверьте цену варианта." : "Укажите основную цену товара или цену варианта."}</span>
            : (view !== "Сообщение" || !ready) && <strong>{formatCompactRubles(price)}</strong>}
          <span>{stock}</span>
        </p>
        {view === "Сообщение" && !variant.inStock && <p className={styles.hint}>Эта строка появится в заказе, когда вариант будет в наличии.</p>}
      </div>
    </div>
  </section>;
}
