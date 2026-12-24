import { Icon } from "@/shared/ui/icon";
import { formatCompactRubles } from "@/shared/lib/money";
import { ProductPhoto } from "./product-photo";
import type { Product } from "../model/types";
import s from "./product-card.module.css";

export function ProductCard({ product, saved, onSave, onOpen }: {
  product: Product; saved: boolean; onSave: () => void; onOpen: () => void;
}) {
  const available = product.variants.filter(item => item.inStock);
  const sizes = [...new Set(available.map(item => item.size).filter(Boolean))];
  return <article className={s.product}>
    <ProductPhoto product={product} decorative className={s.picture} />
    <button className={s.save} aria-label={`${saved ? "Убрать из избранного" : "В избранное"}: ${product.title}`}
      aria-pressed={saved} onClick={onSave}><Icon name="heart" filled={saved} /></button>
    <div className={s.details}>
      <h3><button aria-label={`Подробнее: ${product.title}`} onClick={onOpen}>{product.title}</button></h3>
      <p>{available.length ? sizes.join(" · ") || "В наличии" : "Нет в наличии"}</p>
      <div>
        <strong>{formatCompactRubles(product.priceKopecks)}</strong>
        <button className="icon-button" aria-label={`${product.options ? "Открыть товар" : "Выбрать вариант"}: ${product.title}`} disabled={!available.length} onClick={onOpen}>
          <Icon name="bag" size={19} />
        </button>
      </div>
    </div>
  </article>;
}
