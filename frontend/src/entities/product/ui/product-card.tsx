import { Icon } from "@/shared/ui/icon";
import { productPriceLabel, variantLabel } from "@/shared/model/product";
import { ProductPhoto } from "./product-photo";
import type { Product, ProductVariant } from "../model/types";
import s from "./product-card.module.css";

export function ProductCard({ product, matched, saved, onSave, onOpen }: {
  product: Product; matched?: ProductVariant; saved: boolean; onSave: () => void; onOpen: () => void;
}) {
  const available = product.variants.filter(item => item.inStock);
  const sizes = product.options ? [] : [...new Set(available.map(item => item.size).filter(Boolean))];
  const choices = matched && variantLabel(product, matched, " · ");
  const hasChoices = product.options ? product.options.length > 0 : product.variants.length > 1;
  return <article className={s.product}>
    <ProductPhoto product={product} decorative className={s.picture} />
    <button className={s.save} aria-label={`${saved ? "Убрать из избранного" : "В избранное"}: ${product.title}`}
      aria-pressed={saved} onClick={onSave}><Icon name="heart" filled={saved} /></button>
    <div className={s.details}>
      <h3><button aria-label={`Подробнее: ${product.title}`} onClick={onOpen}>{product.title}</button></h3>
      <p>{available.length ? choices || sizes.join(" · ") || "В наличии" : "Нет в наличии"}</p>
      <div>
        <strong>{productPriceLabel(product, matched ? [matched] : undefined)}</strong>
        <button className="icon-button" aria-label={`${hasChoices ? "Выбрать вариант" : "Открыть товар"}: ${product.title}`} disabled={!available.length} onClick={onOpen}>
          <Icon name="bag" size={19} />
        </button>
      </div>
    </div>
  </article>;
}
