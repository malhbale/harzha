import type { Product } from "../model/types";
import { formatRubles } from "@/shared/lib/money";
import { ProductPhoto } from "./product-photo";

interface Props {
  product: Product;
  onSelect: () => void;
}

export function ProductCard({ product, onSelect }: Props) {
  const available = product.variants.some((variant) => variant.inStock);
  const sizes = [...new Set(product.variants.filter((variant) => variant.inStock).map((variant) => variant.size))];

  return (
    <article className="product-card">
      <button className="product-open" onClick={onSelect} type="button" aria-label={`Подробнее: ${product.title}`}>
        <ProductPhoto product={product} decorative />
        <div className="product-copy">
          <h3>{product.title}</h3>
          <p className="product-description">{product.description}</p>
          <span className="availability">{available ? `Размеры: ${sizes.join(" · ")}` : "Нет в наличии"}</span>
        </div>
      </button>
      <div className="product-actions">
        <strong>{formatRubles(product.priceKopecks)}</strong>
        <button type="button" className="add-button" onClick={onSelect} disabled={!available} aria-label={`Выбрать вариант: ${product.title}`}>+</button>
      </div>
    </article>
  );
}
