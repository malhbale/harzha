import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";

import type { Product } from "@/entities/product";
import type { Appearance } from "@/shared/model/appearance";
import { formatCompactRubles } from "@/shared/lib/money";
import { ShopIcon } from "./shop-icon";
import styles from "./lookbook-cover.module.css";

const demoStories = [
  { id: "dress", title: "Тихое", accent: "лето" },
  { id: "shirt", title: "Лёгкий", accent: "лён" },
];

interface Props {
  name: string;
  products: Product[];
  appearance?: Appearance;
  actions: ReactNode;
  showCover: boolean;
  onOpen: (product: Product) => void;
  onProducts: () => void;
  onDelivery: () => void;
}

type Story = { id: string; photo: string; title: string; accent?: string; product?: Product };

function lookbook(products: Product[], appearance?: Appearance): Story[] {
  if (!appearance) return demoStories.map(story => ({
    ...story, photo: `/demo/lookbook/${story.id}-cover.webp`, product: products.find(item => item.id === story.id),
  }));

  const slides: Story[] = [{ id: "cover", photo: appearance.cover ?? "", title: appearance.headline ?? "" }];
  for (const product of products.slice(0, 3)) {
    if (product.image) slides.push({ id: product.id, photo: product.image, title: product.category, product });
  }
  return slides;
}

export function LookbookCover({ name, products, appearance, actions, showCover, onOpen, onProducts, onDelivery }: Props) {
  const [index, setIndex] = useState(0);
  useEffect(() => { setIndex(0); }, [appearance?.cover, appearance?.headline]);
  const slides = lookbook(products, appearance);
  const active = index % slides.length;
  const story = slides[active];
  const featured = story.product;
  const turn = (step: number) => setIndex(current => (current + step + slides.length) % slides.length);

  return (
    <header className={styles.header}>
      <div className={styles.masthead}>
        <nav className={styles.nav} aria-label="О магазине">
          <button type="button" onClick={onProducts}>Товары</button>
          <button type="button" onClick={onDelivery}>Доставка и оплата</button>
        </nav>
        <div className={styles.wordmark} data-long={name.length > 14} title={name}>
          {appearance?.logo && <img src={appearance.logo} alt="" />}
          <h1>{name}</h1>
        </div>
        {actions}
      </div>
      {showCover && appearance && !appearance.cover && appearance.headline && <p className={styles.headline}>{appearance.headline}</p>}
      {showCover && (!appearance || appearance.cover) && <section className={styles.campaign} data-theme="dark" aria-label={appearance ? "Обложка магазина" : "Лукбук"} aria-roledescription="Карусель"
        data-custom={!!appearance} data-item={!!appearance && !!featured}>
        <Image key={story.photo} data-glisse-backdrop="" alt="" fill unoptimized loading="eager"
          className={styles.photo} data-product={story.id} src={story.photo} />
        <div className={styles.copy} aria-live="polite" aria-atomic="true">
          {slides.length > 1 && <p>{!appearance && <span>Лукбук</span>} <span>0{active + 1} / 0{slides.length}</span></p>}
          {story.title && <h2>{story.title}{story.accent && <> <em>{story.accent}</em></>}</h2>}
          {featured ? (
            <button className={`primary-button ${styles.product}`} onClick={() => onOpen(featured)}>
              <b>{featured.title}</b> <span>{formatCompactRubles(featured.priceKopecks)}</span>
              <ShopIcon name="expand" />
            </button>
          ) : products.length > 0 && <button className={`primary-button ${styles.product}`} onClick={onProducts}>К товарам <ShopIcon name="expand" /></button>}
        </div>
        {slides.length > 1 && <div role="group" aria-label={appearance ? "Листать подборку" : "Листать лукбук"} className={styles.turn}>
          <button className="icon-button" aria-label="Предыдущий товар" onClick={() => turn(-1)}><ShopIcon name="left" /></button>
          <button className="icon-button" aria-label="Следующий товар" onClick={() => turn(1)}><ShopIcon name="right" /></button>
        </div>}
      </section>}
    </header>
  );
}
