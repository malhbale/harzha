"use client";

import { useState } from "react";
import { ProductPhoto, type Product } from "@/entities/product";
import { Icon } from "@/shared/ui/icon";
import { formatCompactRubles } from "@/shared/lib/money";
import { propertyValue, variantLabel } from "@/shared/model/product";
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

export function VariantPicker({ product, onAdd, preferredId }: Props) {
  const available = product.variants.filter(v => v.inStock);
  const start = product.variants.find(v => v.id === preferredId) ?? available[0] ?? product.variants[0];
  const [color, setColor] = useState(start?.color);
  const [size, setSize] = useState(start?.size);
  const colors = [...new Set(product.variants.map(v => v.color))];
  const variants = product.variants.filter(v => v.color === color);
  const selected = variants.find(v => v.inStock && v.size === size);
  return <section className={s.picker}>
    <div className={s.summary}>
      <Gallery product={product} />
      <div>
        <span className={s.sku}>Арт. {product.sku}</span>
        <h3>{product.title}</h3>
        <strong>{formatCompactRubles(product.priceKopecks)}</strong>
        {product.description && <p>{product.description}</p>}
      </div>
    </div>
    {!!product.attributes?.length && <dl className={s.attributes}>
      {product.attributes.map(field => <div key={field.name}>
        <dt>{field.name}</dt><dd>{propertyValue(field)}</dd>
      </div>)}
    </dl>}
    {product.variants.length <= 1 ? <>
      {start && variantLabel(product, start) && <p>
        {start.swatch && <span className={s.swatch} style={{ backgroundColor: start.swatch }} />}{" "}
        {variantLabel(product, start, " · ")}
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
            {swatch && <span className={s.swatch} style={{ backgroundColor: swatch }} />}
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
