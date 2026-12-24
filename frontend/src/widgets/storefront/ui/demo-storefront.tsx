"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import "@fontsource/cormorant-garamond/500.css";
import type { Appearance } from "@/shared/model/appearance";
import type { Shop } from "@/entities/shop";
import { ProductCard, type Product } from "@/entities/product";
import { CartPanel } from "@/features/checkout";
import { VariantPicker } from "@/features/select-variant";
import { Sheet } from "@/shared/ui/sheet";
import { useFavorites } from "../model/use-favorites";
import { useStorefront } from "../model/use-storefront";
import { AppliedCatalogFilters, CatalogFilters } from "./catalog-filters";
import { LookbookCover } from "./lookbook-cover";
import { ShopIcon } from "./shop-icon";
import s from "./demo-storefront.module.css";

interface Props {
  shop: Shop;
  products: Product[];
  initialTheme: "light" | "dark";
  appearance?: Appearance;
  preview?: boolean;
  unpublished?: boolean;
}

export function DemoStorefront({ shop, products, initialTheme, appearance, preview = false, unpublished = false }: Props) {
  const isolated = preview || unpublished;
  const {
    cart, count, changeQuantity, replaceVariant, categories, category, setCategory,
    facets, filters, setFilters, query, setQuery, hasCriteria, resetFilters,
    filtered, selected, preferredId, panel, notice, openProduct, openCart, closePanel, add,
  } = useStorefront(shop, products, isolated);
  const favorites = useFavorites(shop.slug, !isolated);
  const [alternate, setAlternate] = useState(false);
  const theme = alternate ? (initialTheme === "light" ? "dark" : "light") : initialTheme;
  const background = alternate ? undefined : appearance?.background;
  const Root = preview ? "div" : "main";
  const dark = theme === "dark";
  const [savedOnly, setSavedOnly] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const surface = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const catalog = useRef<HTMLElement>(null);
  useEffect(() => { setAlternate(false); }, [appearance?.background]);

  const visible = savedOnly
    ? products.filter(item => favorites.ids.includes(item.id)).map(product => ({ product, matched: undefined }))
    : filtered.map(({ product, variant }) => ({ product, matched: hasCriteria && variant.inStock ? variant : undefined }));
  const title = delivery ? "Доставка и оплата" : panel === "cart" ? "Корзина" : "Товар";

  function toggleTheme() {
    setAlternate(!alternate);
    if (!appearance) document.cookie = `harzha-demo-theme=${dark ? "light" : "dark"}; Path=/demo; Max-Age=31536000; SameSite=Lax`;
  }

  function navigate(saved: boolean) {
    setSavedOnly(saved);
    const scroller = preview ? surface.current?.parentElement : window;
    scroller?.scrollTo({ top: 0 });
  }

  function goToProducts() {
    setSavedOnly(false);
    requestAnimationFrame(() => {
      const target = catalog.current;
      if (!target) return;
      target.focus({ preventScroll: true });
      const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
      const screen = surface.current?.parentElement;
      if (preview && screen) {
        screen.scrollBy({ top: target.getBoundingClientRect().top - screen.getBoundingClientRect().top - screen.clientTop, behavior });
      } else target.scrollIntoView({ behavior });
    });
  }

  const actions = <div className={s.actions}>
    <button className="icon-button" aria-label={dark ? "Включить светлую тему" : "Включить тёмную тему"} onClick={toggleTheme}>
      <ShopIcon name={dark ? "sun" : "moon"} />
    </button>
    <button className="icon-button" aria-label="Избранное" aria-pressed={savedOnly} onClick={() => navigate(!savedOnly)}>
      <ShopIcon name="heart" filled={savedOnly || favorites.ids.length > 0} />
    </button>
    <button className="primary-button" disabled={!cart.ready} onClick={openCart}>
      <ShopIcon name="bag" />Корзина{count ? ` · ${count}` : ""}
    </button>
  </div>;

  return <Root ref={element => { surface.current = element; }} className={s.surface} data-theme={theme}
    data-palette={theme} data-accent={appearance?.accent ?? "coral"} data-preview={preview}
    data-custom={!!background && !["#191b18", "#202124", "#f7f6f2"].includes(background.toLowerCase())}
    style={background ? { "--paper": background } as CSSProperties : undefined}>
    <div className={s.store}>
      <LookbookCover appearance={appearance} name={shop.name} products={products} actions={actions}
        showCover={!savedOnly} onOpen={openProduct} onProducts={() => { resetFilters(); goToProducts(); }} onDelivery={() => setDelivery(true)} />
      <section className={s.catalog} ref={catalog} tabIndex={-1} aria-label={savedOnly ? "Избранное" : "Товары"}>
        {savedOnly ? <h1 className={s.title}>Избранное</h1> : <>
          {shop.description && <p className={s.description}>{shop.description}</p>}
          {products.length > 0 && <div className={s.filters}>
            <div role="search">
              <label className="control">
                <ShopIcon name="search" />
                <input ref={search} type="search" aria-label="Поиск по каталогу" placeholder="Найти товар"
                  maxLength={100} value={query} onChange={event => setQuery(event.target.value)} />
              </label>
            </div>
            {!!facets.length && <CatalogFilters facets={facets} selection={filters} onChange={setFilters} />}
          </div>}
          <AppliedCatalogFilters facets={facets} selection={filters} onChange={setFilters} onEmpty={() => search.current?.focus()} />
          {categories.length > 1 && <div className={s.categories} role="group" aria-label="Категории товаров">
            {[null, ...categories].map(name => <button key={name === null ? "all" : `category:${name}`} className="option" aria-pressed={name === category}
              onClick={() => setCategory(name)}>{name === category && <ShopIcon name="check" size={16} />}{name ?? "Все категории"}</button>)}
          </div>}
          {(hasCriteria || category !== null) && <div className={s.result}>
            <span role="status">Найдено товаров: {filtered.length}</span>
            <button onClick={() => { resetFilters(); search.current?.focus(); }}>Сбросить фильтры</button>
          </div>}
        </>}
        <div className={s.grid} data-single={products.length === 1}>
          {visible.map(({ product, matched }) => <ProductCard key={product.id} product={product} matched={matched}
            saved={favorites.ids.includes(product.id)} onSave={() => favorites.toggle(product.id)} onOpen={() => openProduct(product, matched?.id)} />)}
        </div>
        {!visible.length && <div className={s.empty} role="status">
          <p>{savedOnly ? "Здесь появятся товары, которые вы отметите сердцем." : products.length ? "По вашему запросу ничего не найдено. Измените запрос или сбросьте фильтры." : "В магазине пока нет товаров."}</p>
          {savedOnly && <button className="primary-button" onClick={() => {
            resetFilters();
            goToProducts();
          }}>Все товары</button>}
        </div>}
      </section>
      <footer className={s.footer}>
        <button onClick={() => navigate(savedOnly)}>Наверх ↑</button>
        {preview ? <span>Витрина на Harzha</span> : <a href="/">Витрина на Harzha</a>}
      </footer>
      <nav className={s.mobileNav} aria-label="Разделы магазина">
        <button aria-current={!savedOnly ? "page" : undefined} onClick={goToProducts}><ShopIcon name="category" />Каталог</button>
        <button aria-current={savedOnly ? "page" : undefined} onClick={() => navigate(true)}><ShopIcon name="heart" filled={savedOnly} />Избранное</button>
        <button onClick={() => setDelivery(true)}><ShopIcon name="truck" />Доставка</button>
        <button disabled={!cart.ready} onClick={openCart}><ShopIcon name="bag" />Корзина{count ? ` · ${count}` : ""}</button>
      </nav>
      {(delivery || panel) && <Sheet title={title} onClose={() => { closePanel(); setDelivery(false); }}>
        {delivery && <p className={s.conditions}>{shop.deliveryInfo}</p>}
        {notice && <p role="status" className={s.notice} data-added={panel === "cart"}>
          {panel === "cart" && <ShopIcon name="check" size={18} />}{notice}
        </p>}
        {panel === "product" && selected && <VariantPicker key={selected.id} preferredId={preferredId}
          product={selected} onAdd={add} />}
        {panel === "cart" && <CartPanel demo={!appearance || isolated} items={cart.items} products={products}
          onVariant={replaceVariant}
          shop={isolated ? { ...shop, whatsappPhone: undefined, telegramUsername: undefined } : shop} onChange={changeQuantity} />}
      </Sheet>}
    </div>
  </Root>;
}
