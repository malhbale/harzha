"use client";

import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Button, Combobox, Modal, SearchField, SegmentedControl, Toolbar } from "glisse";
import "glisse/styles.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "@fontsource-variable/manrope";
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
}

export function DemoStorefront({ shop, products, initialTheme }: Props) {
  const {
    cart, count, changeQuantity, categories, category, setCategory, sizes, size, setSize, query, setQuery,
    filtered, selected, panel, notice, openProduct, openCart, closePanel, add,
  } = useStorefront(shop, products);
  const favorites = useFavorites();
  const [theme, setTheme] = useState(initialTheme);
  const [closeUp, setCloseUp] = useState(false);
  const dark = theme === "dark";

  const [savedOnly, setSavedOnly] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [closing, setClosing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [floatingCart, setFloatingCart] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!actionsRef.current) return;
    const observer = new IntersectionObserver(([entry]) => setFloatingCart(!entry.isIntersecting));
    observer.observe(actionsRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (searchOpen) search.current?.focus();
  }, [searchOpen]);

  const catalog = useRef<HTMLElement>(null);
  const total = count ? prepareDraft(cart.items, products).totalKopecks : 0;
  const visible = savedOnly ? filtered.filter((item) => favorites.ids.includes(item.id)) : filtered;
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
    setTheme(next);
    document.cookie = `harzha-demo-theme=${next}; Path=/demo; Max-Age=31536000; SameSite=Lax`;
  }

  function resetFilters(keepSaved = false) {
    setCategory("Все");
    setSize("Все");
    setQuery("");
    setSearchOpen(false);
    setSavedOnly(keepSaved);
  }

  function goToCatalog(saved: boolean) {
    resetFilters(saved);
    catalog.current?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  const actions = (
    <div ref={actionsRef} className={styles.actions}>
      <Toolbar aria-label="Меню магазина" className={styles.tools} data-theme={theme} items={[
        <Button key="delivery" aria-label="Доставка и оплата" icon={<ShopIcon name="truck" />}
          onClick={() => setDelivery(true)} />,
        <Button key="theme" aria-label={dark ? "Включить светлую тему" : "Включить тёмную тему"}
          icon={<ShopIcon name={dark ? "sun" : "moon"} />} onClick={toggleTheme} />,
        <Button key="saved" aria-label="Избранное" aria-pressed={savedOnly} onClick={() => goToCatalog(!savedOnly)}
          icon={<ShopIcon name="heart" filled={savedOnly || favorites.ids.length > 0} />} />,
        <Button key="cart" className={styles.cartTrigger} aria-label={`Корзина, товаров: ${count}`} disabled={!cart.ready} onClick={openCart}
          icon={<ShopIcon name="bag" />}><span className={styles.actionLabel}>Корзина</span>{count > 0 && <span className={styles.count}>{count}</span>}</Button>,
      ]} />
    </div>
  );

  return (
    <main data-theme={theme} className={styles.store}>
      <LookbookCover name={shop.name} products={products} actions={actions}
        onOpen={openProduct} onCatalog={() => goToCatalog(false)} onDelivery={() => setDelivery(true)} />
      <section className={styles.catalog} ref={catalog} id="catalog" aria-label="Каталог">
        <div className={styles.filters} data-search={searchOpen}>
          <div className={styles.heading}>
            <h2>{savedOnly ? "Избранное" : "Каталог"}<sup aria-live="polite">{visible.length}</sup></h2>
            {savedOnly && <Button onClick={() => resetFilters()} aria-label="Все товары" icon={<ShopIcon name="close" />} />}
          </div>
          <div className={styles.photoMode}>
            <SegmentedControl aria-label="Вид фотографий" size="lg" value={closeUp ? "detail" : "item"}
              onValueChange={(value) => setCloseUp(value === "detail")}
              items={[{ value: "item", label: "Целиком" }, { value: "detail", label: "Детали" }]} />
          </div>
          <div className={styles.categories}>
            <SegmentedControl aria-label="Категории товаров" size="lg" value={category} onValueChange={setCategory}
              items={["Все", ...categories].map((value) => ({ value, label: value }))} />
          </div>
          <div className={styles.chips} role="group" aria-label="Категории товаров">
            {["Все", ...categories].map((name) => (
              <Button key={name} aria-pressed={name === category} onClick={() => setCategory(name)}
                variant={name === category ? "filled" : "glass"}>{name}</Button>
            ))}
          </div>
          <div className={styles.refine}>
            <Button className={styles.photoToggle} icon={<ShopIcon name={closeUp ? "hanger" : "zoom"} />}
              aria-label={closeUp ? "Показать товары целиком" : "Показать детали товаров"}
              onClick={() => setCloseUp(!closeUp)} />
            <Button className={styles.searchToggle} icon={<ShopIcon name={searchOpen ? "close" : "search"} />}
              aria-expanded={searchOpen} aria-label={searchOpen ? "Закрыть поиск" : "Поиск товаров"}
              onClick={() => { setSearchOpen(!searchOpen); setQuery(""); }} />
            <SearchField className={styles.search} ref={search} aria-label="Поиск по названию или артикулу"
              placeholder="Поиск" value={query} onValueChange={setQuery} size="lg" style={{ width: "100%" }}
              onKeyDown={(event) => {
                if (event.key === "Escape") { setQuery(""); setSearchOpen(false); }
              }} />
            <Combobox className={styles.size} aria-label="Размер" readOnly size="lg" aria-autocomplete="none"
              value={size} onValueChange={(next) => setSize(next ?? "Все")}
              inputValue={size === "Все" ? "Размер" : `Размер ${size}`}
              onKeyDown={(event) => {
                if ((event.key === "Enter" || event.key === " ") && event.currentTarget.getAttribute("aria-expanded") !== "true") {
                  event.preventDefault();
                  event.currentTarget.click();
                }
              }}
              items={["Все", ...sizes].map((value) => ({ value }))} />
          </div>
        </div>
        <div className={styles.grid}>
          {visible.map((product) => (
            <DemoCard key={product.id} product={product} closeUp={closeUp}
              saved={favorites.ids.includes(product.id)}
              onSave={() => favorites.toggle(product.id)} onOpen={() => openProduct(product)} />
          ))}
        </div>
        {!visible.length && (
          <div className={styles.empty} role="status">
            <p>{savedOnly && !favorites.ids.length ? "Здесь появятся товары, которые вы отметите сердцем." : "По этим фильтрам ничего не найдено."}</p>
            {savedOnly && favorites.ids.length > 0
              ? <Button variant="filled" onClick={() => resetFilters(true)}>Сбросить фильтры</Button>
              : <Button variant="filled" onClick={() => resetFilters()}>Показать все товары</Button>}
          </div>
        )}
      </section>
      <footer className={styles.footer}>
        <a href="#shop-top" className={styles.logo}>{shop.name}</a>
        <a href="/">Витрина на Harzha</a>
      </footer>
      {count > 0 && floatingCart && (
        <div className={styles.basket}>
          <Button icon={<ShopIcon name="bag" />} variant="filled" onClick={openCart}>
            Корзина ({count}){total > 0 && <strong>{formatCompactRubles(total)}</strong>}
          </Button>
        </div>
      )}
      <Modal size="lg" {...modalProps}>
        <Modal.Header>
          <Modal.Title>{title}</Modal.Title>
          <Modal.Close aria-label="Закрыть" />
        </Modal.Header>
        <Modal.Body key={title}>
          {delivery && <p>{shop.deliveryInfo}</p>}
          {notice && <p role="status" className={styles.notice}>{notice}</p>}
          {panel === "product" && selected && (
            <VariantPicker demo product={selected} initialSize={size} onAdd={add}
              initialCloseUp={closeUp} />
          )}
          {panel === "cart" && <CartPanel demo items={cart.items} products={products} shop={shop} onChange={changeQuantity} />}
        </Modal.Body>
      </Modal>
    </main>
  );
}

function DemoCard({ product, closeUp, saved, onSave, onOpen }: {
  product: Product; closeUp: boolean; saved: boolean; onSave: () => void; onOpen: () => void;
}) {
  const sizes = [...new Set(product.variants.filter((item) => item.inStock).map((item) => item.size))];
  return (
    <article className={styles.product}>
      <div className={styles.picture} data-glisse-backdrop="">
        <ProductPhoto product={product} closeUp={closeUp} decorative loading="eager" />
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
