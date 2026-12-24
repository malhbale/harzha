"use client";

import { useEffect, useRef, useState, type CSSProperties, type SyntheticEvent } from "react";
import { Button, Modal, TabBar, Toolbar } from "glisse";
import "glisse/styles.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "@fontsource-variable/manrope";
import type { Appearance } from "@/shared/model/appearance";
import type { Shop } from "@/entities/shop";
import { ProductPhoto, type Product } from "@/entities/product";
import { CartPanel, prepareDraft } from "@/features/checkout";
import { VariantPicker } from "@/features/select-variant";
import { formatCompactRubles } from "@/shared/lib/money";
import { useFavorites } from "../model/use-favorites";
import { useStorefront } from "../model/use-storefront";
import { LookbookCover } from "./lookbook-cover";
import { ShopIcon } from "./shop-icon";
import styles from "./demo-storefront.module.css";

interface Props {
  shop: Shop;
  products: Product[];
  initialTheme: "light" | "dark";
  appearance?: Appearance;
  preview?: boolean;
}

export function DemoStorefront({ shop, products, initialTheme, appearance, preview = false }: Props) {
  const {
    cart, count, changeQuantity, categories, category, setCategory,
    filtered, selected, panel, notice, openProduct, openCart, closePanel, add,
  } = useStorefront(shop, products, preview);
  const favorites = useFavorites(shop.slug, !preview);
  const [alternate, setAlternate] = useState(false);
  const theme = alternate ? (initialTheme === "light" ? "dark" : "light") : initialTheme;
  const background = alternate ? undefined : appearance?.background;
  const Root = preview ? "div" : "main";
  const dark = theme === "dark";

  const [section, setSection] = useState("home");
  const home = section === "home";
  const savedOnly = section === "saved";
  const [delivery, setDelivery] = useState(false);
  const [closing, setClosing] = useState(false);
  const [floatingCart, setFloatingCart] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLElement>(null);
  const catalog = useRef<HTMLElement>(null);

  useEffect(() => { setAlternate(false); }, [appearance?.background]);

  useEffect(() => {
    if (!actionsRef.current) return;
    const observer = new IntersectionObserver(([entry]) => setFloatingCart(!entry.isIntersecting));
    observer.observe(actionsRef.current);
    return () => observer.disconnect();
  }, []);

  const total = count ? prepareDraft(cart.items, products).totalKopecks : 0;
  const visible = savedOnly ? products.filter((item) => favorites.ids.includes(item.id)) : filtered;
  const title = delivery ? "Доставка и оплата" : panel === "cart" ? "Корзина" : "Товар";

  // Glisse завершает анимацию перед нативным событием close. До него сохраняем содержимое окна.
  const modalProps = {
    open: !closing && (delivery || !!panel),
    onOpenChange: (open: boolean) => setClosing(!open),
    onClose(event: SyntheticEvent<HTMLDialogElement>) {
      if (event.currentTarget.open) return;
      closePanel();
      setDelivery(false);
      setClosing(false);
    },
  };

  function toggleTheme() {
    const next = dark ? "light" : "dark";
    setAlternate(!alternate);
    if (!appearance) document.cookie = `harzha-demo-theme=${next}; Path=/demo; Max-Age=31536000; SameSite=Lax`;
  }

  function navigate(next: string) {
    setSection(next);
    if (preview) surface.current?.parentElement?.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
  }

  function goToProducts() {
    setCategory("Все");
    setSection("home");
    requestAnimationFrame(() => {
      const target = catalog.current;
      if (!target) return;
      const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
      const screen = surface.current?.parentElement;
      if (preview && screen) {
        screen.scrollBy({ top: target.getBoundingClientRect().top - screen.getBoundingClientRect().top - screen.clientTop, behavior });
      } else {
        target.scrollIntoView({ behavior });
      }
    });
  }

  const cartContents = <CartPanel demo items={cart.items} products={products} shop={shop} onChange={changeQuantity} />;

  const actions = (
    <div ref={actionsRef} className={styles.actions}>
      <Toolbar aria-label="Меню магазина" className={styles.tools} data-theme={theme} items={[
        <Button key="theme" aria-label={dark ? "Включить светлую тему" : "Включить тёмную тему"}
          icon={<ShopIcon name={dark ? "sun" : "moon"} />} onClick={toggleTheme} />,
        <Button key="saved" className={styles.savedTrigger} aria-label="Избранное" aria-pressed={savedOnly} onClick={() => navigate(savedOnly ? "home" : "saved")}
          icon={<ShopIcon name="heart" filled={savedOnly || favorites.ids.length > 0} />} />,
        <Button key="cart" className={styles.cartTrigger} aria-label={`Корзина, товаров: ${count}`} disabled={!cart.ready} onClick={openCart}
          icon={<ShopIcon name="bag" />}><span>Корзина</span>{count > 0 && <span className={styles.count}>{count}</span>}</Button>,
      ]} />
    </div>
  );

  return (
    <Root ref={element => { surface.current = element; }} className={styles.surface} data-theme={theme} data-preview={preview}
      data-custom={!!background && !["#191b18", "#f7f6f2"].includes(background.toLowerCase())}
      style={background ? { "--paper": background } as CSSProperties : undefined}>
      <div className={styles.store} data-theme={theme}>
        <LookbookCover appearance={appearance} name={shop.name} products={products} actions={actions}
          showCover={home} onOpen={openProduct} onProducts={goToProducts} onDelivery={() => setDelivery(true)} />
        {home || savedOnly ? <section className={styles.catalog} ref={catalog} id="catalog" aria-label={savedOnly ? "Избранное" : "Товары"}>
          {savedOnly && <h1 className={styles.title}>Избранное</h1>}
          {home && categories.length > 0 && (
            <div className={styles.categories} role="group" aria-label="Категории товаров">
              {["Все", ...categories].map(name => (
                <Button key={name} aria-pressed={name === category} onClick={event => {
                  setCategory(name);
                  event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                }} variant={name === category ? "filled" : "glass"}>{name}</Button>
              ))}
            </div>
          )}
          <div className={styles.grid}>
            {visible.map(product => (
              <DemoCard key={product.id} product={product}
                saved={favorites.ids.includes(product.id)}
                onSave={() => favorites.toggle(product.id)} onOpen={() => openProduct(product)} />
            ))}
          </div>
          {!visible.length && (
            <div className={styles.empty} role="status">
              <p>{savedOnly ? "Здесь появятся товары, которые вы отметите сердцем." : "В магазине пока нет товаров."}</p>
              {savedOnly && <Button variant="filled" onClick={goToProducts}>Все товары</Button>}
            </div>
          )}
        </section> : <section className={styles.page}>
          <h1 className={styles.title}>{section === "cart" ? "Корзина" : "Доставка и оплата"}</h1>
          {section === "cart" ? cartContents : <p>{shop.deliveryInfo}</p>}
        </section>}
        <footer className={styles.footer}>
          <a href="#shop-top" className={styles.logo}>{shop.name}</a>
          {preview ? <span>Витрина на Harzha</span> : <a href="/">Витрина на Harzha</a>}
        </footer>
        {count > 0 && floatingCart && section !== "cart" && (
          <div className={styles.basket}>
            <Button icon={<ShopIcon name="bag" />} variant="filled" onClick={openCart}>
              Корзина ({count}){total > 0 && <strong>{formatCompactRubles(total)}</strong>}
            </Button>
          </div>
        )}
        <div className={styles.mobileNav}>
          <TabBar className={styles.tabs} aria-label="Разделы магазина" value={section} onValueChange={navigate}
            items={[
              { value: "home", label: "Главная", icon: <ShopIcon name="home" /> },
              { value: "saved", label: "Избранное", icon: <ShopIcon name="heart" /> },
              { value: "delivery", label: "Доставка", icon: <ShopIcon name="truck" /> },
              { value: "cart", label: count ? `Корзина · ${count}` : "Корзина", icon: <ShopIcon name="bag" /> },
            ]} />
        </div>
        <Modal size="lg" {...modalProps}>
          <Modal.Header>
            <Modal.Title>{title}</Modal.Title>
            <Modal.Close aria-label="Закрыть" />
          </Modal.Header>
          <Modal.Body key={title}>
            {delivery && <p>{shop.deliveryInfo}</p>}
            {notice && <p role="status" className={styles.notice}>{notice}</p>}
            {panel === "product" && selected && (
              <VariantPicker demo product={selected} onAdd={add} />
            )}
            {panel === "cart" && cartContents}
          </Modal.Body>
        </Modal>
      </div>
    </Root>
  );
}

function DemoCard({ product, saved, onSave, onOpen }: {
  product: Product; saved: boolean; onSave: () => void; onOpen: () => void;
}) {
  const sizes = [...new Set(product.variants.filter((item) => item.inStock).map((item) => item.size))];
  return (
    <article className={styles.product}>
      <div className={styles.picture} data-glisse-backdrop="">
        <ProductPhoto product={product} decorative loading="eager" />
      </div>
      <div className={styles.save}>
        <Button aria-label={`${saved ? "Убрать из избранного" : "В избранное"}: ${product.title}`} aria-pressed={saved}
          icon={<ShopIcon name="heart" filled={saved} />} onClick={onSave} />
      </div>
      <div className={styles.details}>
        <div>
          <h3><button type="button" aria-label={`Подробнее: ${product.title}`} onClick={onOpen}>{product.title}</button></h3>
          <p>{sizes.length ? sizes.join(" · ") : "Нет в наличии"}</p>
          <strong>{formatCompactRubles(product.priceKopecks)}</strong>
        </div>
        <Button aria-label={`Выбрать вариант: ${product.title}`} icon={<ShopIcon name="plus" />}
          disabled={!sizes.length} onClick={onOpen} />
      </div>
    </article>
  );
}
