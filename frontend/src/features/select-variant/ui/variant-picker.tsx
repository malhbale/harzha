"use client";

import { useState } from "react";
import { ProductPhoto, type Product } from "@/entities/product";
import { formatRubles } from "@/shared/lib/money";

interface Props {
  product: Product;
  onAdd: (variantId: string) => void;
}

export function VariantPicker({ product, onAdd }: Props) {
  const [variantId, setVariantId] = useState(
    product.variants.find((variant) => variant.inStock)?.id ?? "",
  );
  const selected = product.variants.find((variant) => variant.id === variantId && variant.inStock);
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
      <button type="button" className="primary-button" disabled={!selected} onClick={() => selected && onAdd(selected.id)}>
        В корзину
      </button>
    </section>
  );
}
