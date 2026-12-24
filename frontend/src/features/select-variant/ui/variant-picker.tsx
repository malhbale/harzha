"use client";

import { useRef, useState } from "react";
import { ProductPhoto, type Product, type ProductVariant } from "@/entities/product";
import { Icon } from "@/shared/ui/icon";
import { formatCompactRubles } from "@/shared/lib/money";
import {
  productPriceLabel, propertyKey, propertyValue, variantLabel, variantPrice,
  variantProperties, type ProductAttribute,
} from "@/shared/model/product";
import { matchesChoiceQuery } from "@/shared/model/product-search";
import s from "./variant-picker.module.css";

interface Props {
  product: Product;
  onAdd: (variantId: string) => void;
  preferredId?: string;
}

function Gallery({ product }: { product: Product }) {
  const [index, setIndex] = useState(0);
  const photos = [product.image, ...(product.gallery ?? [])];
  return <div className={s.gallery}>
    <ProductPhoto product={{ ...product, image: photos[index] }} className={s.photo} loading="eager" />
    {photos.length > 1 && <div role="group" aria-label="Фотографии товара" className={s.thumbs}>
      {photos.map((src, i) => <button key={src} aria-pressed={i === index}
        onClick={() => setIndex(i)} aria-label={`Фото ${i + 1} из ${photos.length}`}>
        <img src={src} alt="" />
      </button>)}
    </div>}
  </div>;
}

function Swatch({ color }: { color?: string }) {
  return color ? <span className={s.swatch} aria-hidden="true" style={{ backgroundColor: color }} /> : null;
}

function ChoiceFields({ fields, swatch }: { fields: ProductAttribute[]; swatch?: string }) {
  return <span className={s.fields}>
    {fields.map(field => <span key={field.name + "|" + (field.unit ?? "")}>
      <span className={s.fieldName}>{field.name}</span>{" "}
      <span className={s.fieldValue}>
        {propertyKey(field.name) === "цвет" && <Swatch color={swatch} />}
        <span>{propertyValue(field)}</span>
      </span>
    </span>)}
  </span>;
}

function ConfiguredChoices({ product, current, onChoose }: {
  product: Product;
  current?: ProductVariant;
  onChoose: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const choices = product.variants.map(variant => ({ variant, fields: variantProperties(product, variant) }));
  const visible = choices.filter(({ fields }) => matchesChoiceQuery(fields, query));

  function choose(variant: ProductVariant) {
    if (!variant.inStock) return;
    onChoose(variant.id);
    setQuery("");
    if (details.current) details.current.open = false;
    summary.current?.focus();
  }

  return <div className={s.configured}>
    {current && <div className={s.current} aria-live="polite">
      <ChoiceFields fields={variantProperties(product, current)} swatch={current.swatch} />
    </div>}
    {!current?.inStock && <p role="status">Нет в наличии</p>}
    {choices.length > 1 && <details ref={details} className={s.combinations}>
      <summary ref={summary}>Другие варианты <Icon name="down" size={18} /></summary>
      {choices.length > 8 && <label className="control">
        <Icon name="search" size={18} />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} maxLength={100}
          aria-label="Поиск по вариантам" placeholder="Поиск по вариантам" />
      </label>}
      <div role="group" aria-label="Сочетания параметров" className={s.combinationList}>
        {visible.map(({ variant, fields }) => {
          const active = variant.id === current?.id;
          return <button type="button" className={`option ${s.combination}`} key={variant.id} aria-pressed={active}
            disabled={!variant.inStock} onClick={() => choose(variant)}>
            <ChoiceFields fields={fields} swatch={variant.swatch} />
            <span className={s.combinationPrice}>
              <strong>{formatCompactRubles(variantPrice(product, variant))}</strong>
              {!variant.inStock && <span>Нет в наличии</span>}
              {active && <Icon name="check" size={18} />}
            </span>
          </button>;
        })}
        {!visible.length && <p role="status">Подходящих вариантов нет</p>}
      </div>
    </details>}
  </div>;
}

export function VariantPicker({ product, onAdd, preferredId }: Props) {
  const available = product.variants.filter(v => v.inStock);
  const start = available.find(v => v.id === preferredId)
    ?? available.reduce<ProductVariant | undefined>((best, variant) =>
      !best || variantPrice(product, variant) < variantPrice(product, best) ? variant : best, undefined)
    ?? product.variants[0];
  const [variantId, setVariantId] = useState(start?.id);
  const [color, setColor] = useState(start?.color);
  const [size, setSize] = useState(start?.size);
  const colors = [...new Set(product.variants.map(v => v.color))];
  const variants = product.variants.filter(v => v.color === color);
  const current = product.options
    ? product.variants.find(v => v.id === variantId)
    : variants.find(v => v.size === size);
  const selected = current?.inStock ? current : undefined;

  return <section className={s.picker}>
    <div className={s.summary}>
      <Gallery product={product} />
      <div>
        <span className={s.sku}>Арт. {product.sku}</span>
        <h3>{product.title}</h3>
        <strong aria-live="polite">{productPriceLabel(product, current ? [current] : undefined)}</strong>
        {product.description && <p>{product.description}</p>}
      </div>
    </div>
    {!!product.attributes?.length && <dl className={s.attributes}>
      {product.attributes.map(field => <div key={field.name + "|" + (field.unit ?? "")}>
        <dt>{field.name}</dt><dd>{propertyValue(field)}</dd>
      </div>)}
    </dl>}
    {product.options?.length ? <ConfiguredChoices product={product} current={current} onChoose={setVariantId} />
      : product.options || product.variants.length <= 1 ? <>
        {!product.options && current && variantLabel(product, current) && <p>
          <Swatch color={current.swatch} />{" "}
          {variantLabel(product, current, " · ")}
        </p>}
        {!selected && <p role="status">Нет в наличии</p>}
      </> : <><fieldset>
        <legend>Цвет</legend>
        <div className={s.choices}>
          {colors.map(name => {
            const options = product.variants.filter(v => v.color === name);
            const swatch = options.find(v => v.swatch)?.swatch;
            return <button className="option" key={name} disabled={!options.some(v => v.inStock)}
              aria-pressed={name === color} onClick={() => setColor(name)}>
              <Swatch color={swatch} />
              {name}{name === color && <Icon name="check" size={16} />}
            </button>;
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend>Размер</legend>
        <div className={s.choices}>
          {variants.map(v => <button className="option" key={v.id} disabled={!v.inStock}
            aria-pressed={v.id === selected?.id} onClick={() => setSize(v.size)}>
            {v.size}{!v.inStock && <span className="sr-only"> — нет в наличии</span>}{v.id === selected?.id && <Icon name="check" size={16} />}
          </button>)}
        </div>
        {!selected && <p role="status">{!available.length ? "Нет в наличии" : variants.some(v => v.inStock)
          ? `Размер ${size} недоступен для этого цвета. Выберите другой размер.`
          : "Этот цвет закончился. Выберите другой цвет."}</p>}
      </fieldset></>}
    <div className={s.purchase}>
      <button className="primary-button" disabled={!selected} onClick={() => selected && onAdd(selected.id)}>
        <Icon name="bag" size={20} /> В корзину
      </button>
    </div>
  </section>;
}
