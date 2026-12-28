import { useId, type CSSProperties } from "react";
import { ProductPhoto, type Product } from "@/entities/product";
import { Icon } from "@/shared/ui/icon";
import { colorPresets, sameStyle, styleTemplates, type CatalogStyle, type StyleTemplate } from "./catalog-style";
import styles from "./style-gallery.module.css";

type Props = {
  current: CatalogStyle;
  products: Product[];
  onChoose: (style: CatalogStyle) => void;
};

function templateDescription({ style }: StyleTemplate) {
  const palette = colorPresets.find(preset => preset.background === style.background && preset.accent === style.accent);
  const corners = style.corners === "rounded" ? "Скруглённые углы" : "Прямые углы";
  const fit = style.fit === "contain" ? "Фото целиком" : "Фото заполняет кадр";
  const accent = style.accent === "olive" ? "Оливковый акцент" : "Коралловый акцент";
  return `${corners}. ${fit}. Фон «${palette?.title ?? style.background}». ${accent}.`;
}

function Sample({ template, products }: { template: StyleTemplate; products: Product[] }) {
  const { style, sample } = template;
  return <span aria-hidden="true" className={styles.sample}
    data-layout={style.layout} data-ratio={style.ratio} data-fit={style.fit} data-corners={style.corners}
    style={{ "--sample-background": style.background, "--sample-accent": sample } as CSSProperties}>
    <span className={styles.miniHeader}><span /><span /></span>
    <span className={styles.miniCatalog}>
      {[products[0], products[1]].map((product, index) => {
        const image = product?.image;
        const localImage = image && (image.startsWith("/demo/") || /^\/api\/catalog\/[^/?#,\s]+$/.test(image));
        return <span key={index} className={styles.miniCard}>
          {product && localImage ? <ProductPhoto product={product} as="span" className={styles.photo} decorative
            loading="lazy" fetchPriority="low" sizes="48px" maxWidth={128} />
            : <span className={styles.placeholder} />}
          <span className={styles.miniDetails}><span /><span /></span>
        </span>;
      })}
    </span>
  </span>;
}

export function StyleGallery({ current, products, onChoose }: Props) {
  const id = useId();

  return <div className={styles.gallery} role="group" aria-label="Шаблоны витрины">
    <div className={styles.options}>
      {styleTemplates.map((template, index) => {
        const selected = sameStyle(current, template.style);
        const name = `${id}-${index}-name`;
        const hint = `${id}-${index}-hint`;
        const details = `${id}-${index}-details`;
        const description = templateDescription(template);
        return <button key={template.title} className={styles.tile} type="button" aria-pressed={selected}
          aria-labelledby={name} aria-describedby={`${hint} ${details}`} title={`${template.hint}. ${description}`}
          onClick={() => onChoose(template.style)}>
          <Sample template={template} products={products} />
          <span className={styles.label}>
            <span className={styles.name}>
              <strong id={name}>{template.title}</strong>
              {selected && <span className={styles.check} aria-hidden="true"><Icon name="check" size={12} /></span>}
            </span>
            <small id={hint}>{template.hint}</small>
          </span>
          <span className="sr-only" id={details}>{description}</span>
        </button>;
      })}
    </div>
  </div>;
}
