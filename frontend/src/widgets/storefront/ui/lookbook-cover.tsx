import Image from "next/image";
import { useState, type ReactNode } from "react";
import { Button, Toolbar } from "glisse";
import type { Product } from "@/entities/product";
import { formatCompactRubles } from "@/shared/lib/money";
import { ShopIcon } from "./shop-icon";
import styles from "./lookbook-cover.module.css";

const stories = [
  { id: "dress", title: "Тихое", accent: "лето" },
  { id: "shirt", title: "Лёгкий", accent: "лён" },
];

interface Props {
  name: string;
  products: Product[];
  actions: ReactNode;
  onOpen: (product: Product) => void;
  onCatalog: () => void;
  onDelivery: () => void;
}

export function LookbookCover({ name, products, actions, onOpen, onCatalog, onDelivery }: Props) {
  const [index, setIndex] = useState(0);
  const story = stories[index];
  const featured = products.find((item) => item.id === story.id);
  const turn = (step: number) => setIndex((current) => (current + step + stories.length) % stories.length);

  return (
    <header id="shop-top" className={styles.header}>
      <div className={styles.masthead}>
        <nav className={styles.nav} aria-label="О магазине">
          <button type="button" onClick={onCatalog}>Каталог</button>
          <button type="button" onClick={onDelivery}>Доставка и оплата</button>
        </nav>
        <a className={styles.wordmark} href="#shop-top">{name}</a>
        {actions}
      </div>
      <section className={styles.campaign} data-theme="dark" aria-label="Лукбук" aria-roledescription="Карусель">
        <Image key={story.id} data-glisse-backdrop="" alt="" fill unoptimized loading="eager"
          className={styles.photo} data-product={story.id} src={`/demo/lookbook/${story.id}-cover.webp`} />
        <div className={styles.copy} aria-live="polite" aria-atomic="true">
          <p>Лукбук <span /> 0{index + 1} / 0{stories.length}</p>
          <h1>{story.title} <em>{story.accent}</em></h1>
          {featured && (
            <Button className={styles.product} onClick={() => onOpen(featured)}>
              {featured.title} <span>{formatCompactRubles(featured.priceKopecks)}</span>
              <ShopIcon name="expand" />
            </Button>
          )}
        </div>
        <Toolbar aria-label="Листать лукбук" className={styles.turn} items={[
          <Button key="prev" icon={<ShopIcon name="left" />} aria-label="Предыдущий товар" onClick={() => turn(-1)} />,
          <Button key="next" icon={<ShopIcon name="right" />} aria-label="Следующий товар" onClick={() => turn(1)} />,
        ]} />
      </section>
    </header>
  );
}
