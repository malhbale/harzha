import { Icon } from "@/shared/ui/icon";
import { productPriceLabel, variantLabel } from "@/shared/model/product";
import { ProductPhoto } from "./product-photo";
import type { Product, ProductVariant } from "../model/types";
import s from "./product-card.module.css";

interface Props {
  product: Product;
  matched?: ProductVariant;
  saved: boolean;
  onSave: () => void;
  onOpen: () => void;
  onQuickAdd?: () => void;
  cartReady?: boolean;
  single?: boolean;
}

export function ProductCard({ product, matched, saved, onSave, onOpen, onQuickAdd, cartReady, single }: Props) {
  const available = product.variants.filter(item => item.inStock);
  const sizes = product.options ? [] : [...new Set(available.map(item => item.size).filter(Boolean))];
  const choices = matched && variantLabel(product, matched, " · ");
  const canQuickAdd = product.options?.length === 0 && product.variants.length === 1 && onQuickAdd;
  const hasChoices = product.options ? product.options.length > 0 : product.variants.length > 1;
  const sizesHint = single
    ? "(max-width: 420px) 92vw, 384px"
    : "(max-width: 311px) 92vw, (max-width: 639px) 46vw, (max-width: 959px) 31vw, 300px";

  return <article className={s.product}>
    <ProductPhoto product={product} decorative
      className={product.image?.startsWith("/api/catalog/") ? `${s.picture} ${s.uploaded}` : s.picture}
      sizes={sizesHint} />
    <div className={s.details}>
      <span className={s.category}>{product.category}</span>
      <h3><button className={s.open} aria-label={`Подробнее: ${product.title}`} onClick={onOpen}>{product.title}</button></h3>
      {(choices || sizes.length > 0) && <p className={s.variants}>{choices || sizes.join(" · ")}</p>}
      <div className={s.purchase}>
        <strong>{productPriceLabel(product, matched ? [matched] : undefined)}</strong>
        {available.length === 0 ? <span className={s.unavailable}>Нет в наличии</span> : canQuickAdd
          ? <button className="primary-button" aria-label={`В корзину: ${product.title}`} disabled={!cartReady} onClick={onQuickAdd}>
            В корзину
          </button>
          : <button className="secondary-button" aria-label={`${hasChoices ? "Выбрать вариант" : "Открыть товар"}: ${product.title}`} onClick={onOpen}>
            {hasChoices ? <span>Выбрать<span className={s.chooseSuffix}> вариант</span></span> : "Открыть товар"}
          </button>}
      </div>
    </div>
    <button className={s.save} aria-label={`${saved ? "Убрать из избранного" : "В избранное"}: ${product.title}`}
      aria-pressed={saved} onClick={onSave}><Icon name="heart" size={20} filled={saved} /></button>
  </article>;
}
