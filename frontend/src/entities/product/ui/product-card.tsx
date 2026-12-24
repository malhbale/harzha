import { Icon } from "@/shared/ui/icon";
import { formatCompactRubles } from "@/shared/lib/money";
import { ProductPhoto } from "./product-photo";
import type { Product } from "../model/types";
import s from "./product-card.module.css";

export function ProductCard({ product, saved, onSave, onOpen }: {
  product: Product; saved: boolean; onSave: () => void; onOpen: () => void;
}) {
  const sizes = [...new Set(product.variants.filter(item => item.inStock).map(item => item.size))];
  return <article className={s.product}>
    <ProductPhoto product={product} decorative className={s.picture} />
    <button className={s.save} aria-label={`${saved ? "Убрать из избранного" : "В избранное"}: ${product.title}`}
      aria-pressed={saved} onClick={onSave}><Icon name="heart" filled={saved} /></button>
    <div className={s.details}>
      <h3><button aria-label={`Подробнее: ${product.title}`} onClick={onOpen}>{product.title}</button></h3>
      <p>{sizes.length ? sizes.join(" · ") : "Нет в наличии"}</p>
      <div>
        <strong>{formatCompactRubles(product.priceKopecks)}</strong>
        <button className="icon-button" aria-label={`Выбрать вариант: ${product.title}`} disabled={!sizes.length} onClick={onOpen}>
          <Icon name="bag" size={19} />
        </button>
      </div>
    </div>
  </article>;
}
