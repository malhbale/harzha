"use client";

import { useState } from "react";
import { Button } from "glisse";
import { ProductPhoto, type Product } from "@/entities/product";
import { formatCompactRubles, formatRubles } from "@/shared/lib/money";
import styles from "./variant-picker.module.css";

interface Props {
  product: Product;
  onAdd: (variantId: string) => void;
  demo?: boolean;
  initialSize?: string;
  initialCloseUp?: boolean;
}

const swatches: Record<string, string> = {
  Молочный: "#fffaf0",
  Чёрный: "#272522",
  Бежевый: "#c5a88a",
};

export function VariantPicker({ product, onAdd, demo, initialSize, initialCloseUp = false }: Props) {
  const [closeUp, setCloseUp] = useState(initialCloseUp);
  const [variantId, setVariantId] = useState(() =>
    product.variants.find((variant) => variant.inStock && variant.size === initialSize)?.id ??
    product.variants.find((variant) => variant.inStock)?.id ?? ""
  );
  const current = product.variants.find((variant) => variant.id === variantId);
  const selected = current?.inStock ? current : undefined;
  const add = () => selected && onAdd(selected.id);

  if (demo) {
    const colors = [...new Set(product.variants.map((variant) => variant.color))];
    const sizes = product.variants.filter((variant) => variant.color === current?.color);
    return (
      <section className={styles.picker}>
        <div className={styles.summary}>
          <div className={styles.gallery}>
            <ProductPhoto product={product} closeUp={closeUp} className={styles.photo} />
            <Button size="sm" onClick={() => setCloseUp(!closeUp)}>
              {closeUp ? "Целиком" : "Детали"}
            </Button>
          </div>
          <div>
            <span className={styles.sku}>Арт. {product.sku}</span>
            <h2>{product.title}</h2>
            <p>{product.description}</p>
            <strong>{formatCompactRubles(product.priceKopecks)}</strong>
          </div>
        </div>
        {current && <>
          <fieldset>
            <legend>Цвет</legend>
            <div className={styles.choices}>
              {colors.map((color) => {
                const variants = product.variants.filter((variant) => variant.color === color);
                const available = variants.find((variant) => variant.inStock);
                const next = variants.find((variant) => variant.size === current.size) ?? available;
                const active = color === current.color;
                return (
                  <Button key={color} disabled={!available} aria-pressed={active}
                    variant={active ? "filled" : "glass"} onClick={() => next && setVariantId(next.id)}>
                    <span className={styles.swatch} style={{ backgroundColor: swatches[color] ?? product.tone }} />
                    {color}
                  </Button>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>Размер</legend>
            <div className={styles.choices}>
              {sizes.map((variant) => (
                <Button key={variant.id} disabled={!variant.inStock}
                  aria-pressed={variant.id === selected?.id}
                  variant={variant.id === selected?.id ? "filled" : "glass"}
                  onClick={() => setVariantId(variant.id)}>
                  {variant.size}
                </Button>
              ))}
            </div>
            {!selected && <p role="status">Размер {current.size} недоступен. Выберите другой.</p>}
          </fieldset>
        </>}
        <Button variant="filled" disabled={!selected} onClick={add}>
          {current ? "В корзину" : "Нет в наличии"}
        </Button>
      </section>
    );
  }

  return (
    <section className="variant-picker">
      <ProductPhoto product={product} className="detail-photo" />
      <h2>{product.title}</h2>
      <p className="detail-price">{formatRubles(product.priceKopecks)}</p>
      <p>{product.description}</p>
      <fieldset>
        <legend>Цвет и размер</legend>
        <div className="variant-options">
          {product.variants.map((variant) => (
            <button type="button" key={variant.id} disabled={!variant.inStock}
              aria-pressed={variantId === variant.id} className="option" onClick={() => setVariantId(variant.id)}>
              {variant.color} / {variant.size}
            </button>
          ))}
        </div>
      </fieldset>
      <button type="button" className="primary-button" disabled={!selected} onClick={add}>
        В корзину
      </button>
    </section>
  );
}
