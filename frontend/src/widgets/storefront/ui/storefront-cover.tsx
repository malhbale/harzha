import { useState } from "react";
import type { Product } from "@/entities/product";
import type { Appearance } from "@/shared/model/appearance";
import { productPriceLabel } from "@/shared/model/product";
import { CatalogImage } from "@/shared/ui/catalog-image";
import { ShopIcon } from "./shop-icon";
import s from "./storefront-cover.module.css";

interface Props {
  appearance: Appearance & { cover: string };
  products: Product[];
  onOpen: (product: Product) => void;
  onProducts: () => void;
  preview?: boolean;
}

const coverSizes = [
  "(width < 40rem) calc(100vw - 2 * clamp(14px, 4.1vw, 16px) - 2px)",
  "(width < 64rem) calc(100vw - max(96px, 6rem) - 50px)",
  "min(1150px, calc(100vw - 66px))",
].join(", ");

export function StorefrontCover({ appearance, products, onOpen, onProducts, preview }: Props) {
  const [index, setIndex] = useState(0);
  const featured = appearance.presentation?.coverMode === "banner"
    ? [] : products.filter(product => product.image).slice(0, 3);
  const length = featured.length + 1;
  const active = index % length;
  const product = featured[active - 1];
  const photo = product?.image ?? appearance.cover;
  const turn = (step: number) => setIndex(current => (current + step + length) % length);

  return <section className={s.cover} aria-label="Обложка магазина">
    <div className={s.media} data-item={!!product} data-focus={product ? undefined : appearance.presentation?.coverFocus}>
      <CatalogImage key={photo} src={photo} alt="" fill unoptimized maxWidth={1280}
        loading={preview ? "lazy" : "eager"} fetchPriority={!preview && !product ? "high" : undefined}
        sizes="(max-width: 1280px) 100vw, 1280px" catalogSizes={coverSizes} />
    </div>
    {(appearance.headline || products.length > 0) && <div className={s.caption}>
      <div className={s.copy} aria-live="polite">
        {product ? <h2>{product.title}</h2> : appearance.headline && <h2>{appearance.headline}</h2>}
        {product && <p>{productPriceLabel(product)}</p>}
      </div>
      <div className={s.actions}>
        {product
          ? <button type="button" className="secondary-button" onClick={() => onOpen(product)} aria-label={`Подробнее: ${product.title}`}>Подробнее</button>
          : products.length > 0 && <button type="button" className="secondary-button" onClick={onProducts}><span>К товарам</span><ShopIcon name="down" size={18} /></button>}
        {length > 1 && <div className={s.turn} role="group" aria-label="Листать подборку">
          <button type="button" className="icon-button" aria-label="Предыдущий товар" onClick={() => turn(-1)}><ShopIcon name="left" /></button>
          <button type="button" className="icon-button" aria-label="Следующий товар" onClick={() => turn(1)}><ShopIcon name="right" /></button>
        </div>}
      </div>
    </div>}
  </section>;
}
