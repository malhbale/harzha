"use client";

import { useRef, useState } from "react";
import type { Product, ProductVariant } from "@/entities/product";
import { Icon } from "@/shared/ui/icon";
import { formatCompactRubles } from "@/shared/lib/money";
import {
  productPriceLabel, propertyKey, propertyValue, variantLabel, variantPrice,
  variantProperties, type ProductAttribute,
} from "@/shared/model/product";
import { matchesChoiceQuery } from "@/shared/model/product-search";
import { ProductGallery } from "./product-gallery";
import s from "./variant-picker.module.css";

interface Props {
  product: Product;
  onAdd: (variantId: string) => void;
  preferredId?: string;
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
  const many = choices.length > 4;

  function choose(variant: ProductVariant) {
    if (!variant.inStock) return;
    onChoose(variant.id);
    setQuery("");
    if (details.current) details.current.open = false;
    summary.current?.focus();
  }

  const list = <div role="group" aria-label="Сочетания параметров" className={s.combinationList}>
    {visible.map(({ variant, fields }) => {
      const active = variant.id === current?.id;
      return <button type="button" className={`option ${s.combination}`} key={variant.id} aria-pressed={active}
        disabled={!variant.inStock} onClick={() => choose(variant)}>
        <ChoiceFields fields={fields} swatch={variant.swatch} />
        <span className={s.combinationPrice}>
          <strong>{formatCompactRubles(variantPrice(product, variant))}</strong>
          <span>{variant.inStock ? active ? "Выбран" : "В наличии" : "Нет в наличии"}</span>
          {active && <Icon name="check" size={18} />}
        </span>
      </button>;
    })}
    {!visible.length && <p role="status">Подходящих вариантов нет</p>}
  </div>;

  return <div className={s.configured}>
    <h4>Варианты</h4>
    {(many || choices.length === 1) && current && <div className={s.current} aria-live="polite">
      <ChoiceFields fields={variantProperties(product, current)} swatch={current.swatch} />
      <p className={s.currentState}>{current.inStock ? "В наличии" : "Нет в наличии"}</p>
    </div>}
    {many ? <details ref={details} className={s.combinations}>
      <summary ref={summary}><span>Другие варианты <small>{choices.length}</small></span><Icon name="down" size={18} /></summary>
      {choices.length > 8 && <label className={`control ${s.variantSearch}`}>
        <Icon name="search" size={18} />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} maxLength={100}
          aria-label="Поиск по вариантам" placeholder="Поиск по вариантам" />
      </label>}
      {list}
    </details> : choices.length > 1 && list}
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
      <ProductGallery product={product} />
      <div className={s.identity}>
        {product.sku && <span className={s.sku}>Арт. {product.sku}</span>}
        <h3>{product.title}</h3>
        <strong className={s.mainPrice} aria-live="polite">{productPriceLabel(product, current ? [current] : undefined)}</strong>
      </div>
    </div>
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
          {variants.map(v => <button className={`option ${s.legacySize}`} key={v.id} disabled={!v.inStock}
            aria-label={v.inStock ? v.size : `${v.size} — нет в наличии`} aria-describedby={`size-price-${v.id}`}
            aria-pressed={v.id === selected?.id} onClick={() => setSize(v.size)}>
            <span>{v.size} {v.id === selected?.id && <Icon name="check" size={16} />}</span>
            <small id={`size-price-${v.id}`}>{formatCompactRubles(variantPrice(product, v))}{!v.inStock && " · нет в наличии"}</small>
          </button>)}
        </div>
        {!selected && <p role="status">{!available.length ? "Нет в наличии" : variants.some(v => v.inStock)
          ? `Размер ${size} недоступен для этого цвета. Выберите другой размер.`
          : "Этот цвет закончился. Выберите другой цвет."}</p>}
      </fieldset></>}
    {(product.description || !!product.attributes?.length) && <div className={s.productInfo}>
      {product.description && <p>{product.description}</p>}
      {!!product.attributes?.length && <dl className={s.attributes}>
        {product.attributes.map(field => <div key={field.name + "|" + (field.unit ?? "")}>
          <dt>{field.name}</dt><dd>{propertyValue(field)}</dd>
        </div>)}
      </dl>}
    </div>}
    <div className={s.purchase}>
      <button className="primary-button" disabled={!selected} onClick={() => selected && onAdd(selected.id)}>
        <Icon name="bag" size={20} /> В корзину
      </button>
    </div>
  </section>;
}
