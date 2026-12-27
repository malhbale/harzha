"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Appearance } from "@/shared/model/appearance";
import { MAX_LINES, MAX_QUANTITY } from "@/entities/cart";
import type { Shop } from "@/entities/shop";
import { ProductCard, type Product } from "@/entities/product";
import { CartPanel } from "@/features/checkout";
import { VariantPicker } from "@/features/select-variant";
import { Sheet } from "@/shared/ui/sheet";
import { HarzhaLogo } from "@/shared/ui/harzha-logo";
import { useFavorites } from "../model/use-favorites";
import { useStorefront } from "../model/use-storefront";
import { AppliedCatalogFilters, CatalogFilters, CatalogFilterTrigger } from "./catalog-filters";
import { StorefrontCover } from "./storefront-cover";
import { ShopIcon } from "./shop-icon";
import s from "./demo-storefront.module.css";

interface Props {
  shop: Shop;
  products: Product[];
  initialTheme?: "light" | "dark";
  appearance?: Appearance;
  preview?: boolean;
  unpublished?: boolean;
}

const productQuantity = new Intl.PluralRules("ru");

function productCount(count: number) {
  const number = productQuantity.select(count);
  return count + " " + (number === "one" ? "товар" : number === "few" ? "товара" : "товаров");
}

function revealCategory(button: HTMLButtonElement) {
  const rail = button.parentElement;
  if (!rail) return;
  const viewport = rail.getBoundingClientRect();
  const target = button.getBoundingClientRect();
  const before = target.left - viewport.left - 5;
  const after = target.right - viewport.right + 5;
  if (before < 0 || after > 0) rail.scrollBy({ left: before < 0 ? before : after, behavior: "instant" });
}

export function DemoStorefront({ shop, products, initialTheme, appearance, preview = false, unpublished = false }: Props) {
  const demo = !appearance;
  const isolated = preview || unpublished;
  const {
    cart, count, changeQuantity, replaceVariant, categories, category, setCategory,
    preferences, setPreferences, applyFilters,
    facets, filters, setFilters, query, setQuery, hasCriteria, resetFilters, countMatches,
    filtered, selected, preferredId, panel, notice, externalCartChanged, acknowledgeCart,
    openProduct, openCart, closePanel, add, quickAdd,
  } = useStorefront(shop, products, isolated);
  const favorites = useFavorites(shop.slug, !isolated);
  const [alternate, setAlternate] = useState(false);
  const [systemTheme, setSystemTheme] = useState<"light" | "dark">();
  const [demoTheme, setDemoTheme] = useState<"light" | "dark">();
  const theme = demo ? demoTheme ?? initialTheme ?? systemTheme
    : alternate ? (initialTheme === "light" ? "dark" : "light") : initialTheme;
  const background = alternate ? undefined : appearance?.background;
  const Root = preview ? "div" : "main";
  const dark = theme === "dark";
  const [savedOnly, setSavedOnly] = useState(false);
  const [favoriteNotice, setFavoriteNotice] = useState("");
  const savedCountId = useId();
  const [filterOpen, setFilterOpen] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const surface = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const catalog = useRef<HTMLElement>(null);
  const desktopFavorite = useRef<HTMLButtonElement>(null);
  const favoriteTab = useRef<HTMLButtonElement>(null);
  const cartUpdate = useRef<HTMLDivElement>(null);
  useEffect(() => { setAlternate(false); }, [appearance?.background]);
  useEffect(() => {
    if (!demo || initialTheme) return;
    const preference = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemTheme(preference.matches ? "dark" : "light");
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, [demo, initialTheme]);
  useLayoutEffect(() => {
    if (!externalCartChanged || delivery) return;
    const feedback = cartUpdate.current;
    const dialog = feedback?.closest("dialog[open]");
    const active = document.activeElement;
    if (!dialog || dialog.contains(active) || active?.closest("dialog[open]")) return;
    feedback?.focus();
  }, [cart.revision, delivery, externalCartChanged]);

  const savedProducts = products.filter(item => favorites.ids.includes(item.id));
  const visible = savedOnly
    ? savedProducts.map(product => ({ product, matched: undefined }))
    : filtered.map(({ product, variant }) => ({ product, matched: hasCriteria && variant.inStock ? variant : undefined }));
  const title = delivery ? "Доставка и оплата" : panel === "cart" ? "Корзина" : "Товар";
  const hasFilters = hasCriteria || category !== null || preferences.availableOnly || preferences.order !== "default";
  const quantities = new Map(cart.items.map(row => [row.variantId, row.quantity]));

  function toggleTheme() {
    if (demo) {
      const current = theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = current === "dark" ? "light" : "dark";
      setDemoTheme(next);
      document.cookie = `harzha-demo-theme=${next}; Path=/demo; Max-Age=31536000; SameSite=Lax`;
    } else setAlternate(!alternate);
  }

  function goToProducts(saved: boolean) {
    setSavedOnly(saved);
    requestAnimationFrame(() => {
      const target = catalog.current;
      if (!target) return;
      target.focus({ preventScroll: true });
      const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
      const screen = surface.current?.parentElement;
      if (preview && screen) {
        screen.scrollBy({ top: target.getBoundingClientRect().top - screen.getBoundingClientRect().top - screen.clientTop, behavior });
      } else target.scrollIntoView({ behavior, block: "start" });
    });
  }

  function reset() {
    resetFilters();
    search.current?.focus();
  }

  function restoreVisibleButton(selector: string) {
    // Sheet handles the original opener. It may now be hidden by a layout
    // change while the dialog was open (rotation or larger text).
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const buttons = surface.current?.querySelectorAll<HTMLButtonElement>(selector);
      Array.from(buttons ?? []).find(button => button.getClientRects().length)?.focus();
    });
  }

  const catalogTab = <button type="button" className={s.home} aria-current={savedOnly ? undefined : "page"} onClick={() => goToProducts(false)}>
    <span className={s.symbol}><ShopIcon name="category" size={22} /></span>Каталог
  </button>;
  const deliveryTab = shop.deliveryInfo?.trim() && <button type="button" className={s.delivery} data-delivery aria-label="Доставка и оплата"
    aria-haspopup="dialog" onClick={() => setDelivery(true)}>
    <span className={s.symbol}><ShopIcon name="truck" size={22} /></span>Доставка
  </button>;
  const favoriteButton = (wide: boolean) => <button type="button" className={s.favorites}
    ref={wide ? desktopFavorite : favoriteTab} aria-current={savedOnly ? "page" : undefined}
    aria-describedby={savedProducts.length ? savedCountId : undefined} onClick={() => goToProducts(true)}>
    <span className={s.symbol}>
      <ShopIcon name="heart" size={22} filled={savedOnly} />
      {savedProducts.length > 0 && <span className={s.badge} aria-hidden="true">{savedProducts.length}</span>}
    </span>
    Избранное
  </button>;
  const cartTab = <button type="button" data-cart aria-haspopup="dialog" disabled={!cart.ready} onClick={openCart}
    aria-label={count ? `Корзина, ${productCount(count)}` : "Корзина"}>
    <span className={s.symbol}>
      <ShopIcon name="bag" size={22} />
      {count > 0 && <span className={s.badge} aria-hidden="true">{count}</span>}
    </span>
    Корзина
  </button>;
  const themeToggle = <button type="button" className={`icon-button ${s.theme}`}
    aria-label={dark ? "Включить светлую тему" : "Включить тёмную тему"} onClick={toggleTheme}>
    <ShopIcon name={dark ? "sun" : "moon"} size={22} />
  </button>;
  const filterTrigger = <CatalogFilterTrigger selection={filters} preferences={preferences}
    open={filterOpen} onOpen={() => setFilterOpen(true)} />;
  const showControls = !savedOnly && products.length > 0;

  return <Root ref={element => { surface.current = element; }} className={s.surface} data-theme={theme}
    data-palette={theme ?? "system"} data-accent={appearance?.accent ?? "coral"} data-preview={preview}
    data-custom={Boolean(background)}
    style={background ? { "--paper": background } as CSSProperties : undefined}>
    <div className={s.store}>
      <nav className={s.header} aria-label="Разделы магазина">
        <div className={s.topBar}>
          <div className={s.mast}>
            <div className={s.identity}>
              {appearance?.logo && <img src={appearance.logo} alt="" />}
              {demo ? <>
                <h1 aria-label="Harzha"><HarzhaLogo /></h1>
                <span className={s.demoLabel}>Демо</span>
              </> : <h1>{shop.name}</h1>}
            </div>
            {themeToggle}
          </div>
          <div className={`${s.nav} ${s.wide}`}>{catalogTab}{deliveryTab}</div>
          {showControls && <div className={s.filters}>
            <div className={s.search} role="search" aria-label="Поиск товаров">
              <div className="control">
                <ShopIcon name="search" size={20} />
                <input ref={search} type="search" aria-label="Поиск по каталогу" placeholder="Поиск"
                  maxLength={100} value={query} onChange={event => setQuery(event.target.value)} />
                {query && <button type="button" className="icon-button" aria-label="Очистить поиск" onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}><ShopIcon name="close" size={18} /></button>}
              </div>
            </div>
            <div className={s.compactFilters} data-filter-trigger>{filterTrigger}</div>
          </div>}
          <div className={`${s.nav} ${s.wide}`}>{favoriteButton(true)}{cartTab}</div>
          {themeToggle}
        </div>
        <div className={`${s.nav} ${s.compact}`}>
          {catalogTab}{favoriteButton(false)}{deliveryTab}{cartTab}
        </div>
        <span className="sr-only" id={savedCountId}>{productCount(savedProducts.length)}</span>
        <p className="sr-only" role="status">{favoriteNotice}</p>
        <p className="sr-only" role="status">{!panel && !notice?.error && notice?.text}</p>
      </nav>
      {filterOpen && <CatalogFilters facets={facets} selection={filters} preferences={preferences}
        onChange={applyFilters} countMatches={countMatches} onClose={() => {
          setFilterOpen(false);
          restoreVisibleButton("[data-filter-trigger] button");
        }} />}
      {!savedOnly && !demo && <div className={s.intro}>
        {appearance.cover
          ? <StorefrontCover key={appearance.cover} appearance={{ ...appearance, cover: appearance.cover }} products={products}
              onOpen={openProduct} onProducts={() => goToProducts(false)} />
          : appearance.headline && <p className={s.headline}>{appearance.headline}</p>}
        {shop.description && <p className={s.description}>{shop.description}</p>}
      </div>}
      <section className={s.catalog} ref={catalog} tabIndex={-1} aria-label={savedOnly ? "Избранное" : "Товары"}>
        <div className={s.catalogToolbar}>
          <div className={s.catalogHeading} data-catalog={!savedOnly} data-quiet={!savedOnly && !hasFilters}>
            <h2>{savedOnly ? "Избранное" : "Каталог"}</h2>
            <span role="status" className={s.catalogCount}>
              <span className={s.countLabel}>{productCount(visible.length)}</span>
              <span className={s.countNumber} aria-hidden="true">{visible.length}</span>
            </span>
          </div>
          {!savedOnly && categories.length > 1 && <div className={s.categories} role="group" aria-label="Категории товаров">
            {[null, ...categories].map(name => <button key={name === null ? "all" : `category:${name}`}
              type="button" aria-pressed={name === category} aria-label={name ?? "Все категории"}
              onFocus={event => revealCategory(event.currentTarget)} onClick={() => setCategory(name)}>{name ?? "Все"}</button>)}
          </div>}
          {showControls && <div className={s.wideFilters} data-filter-trigger>{filterTrigger}</div>}
        </div>
        {!savedOnly && hasFilters && <div className={s.applied}>
          <AppliedCatalogFilters facets={facets} selection={filters} preferences={preferences}
            onChange={setFilters} onPreferences={setPreferences} onEmpty={() => search.current?.focus()} />
          <button type="button" className={s.reset} onClick={reset}>Сбросить фильтры</button>
        </div>}
        {visible.length > 0 ? <div className={s.grid} data-single={products.length === 1}>
          {visible.map(({ product, matched }) => <ProductCard key={product.id} product={product} matched={matched}
            saved={favorites.ids.includes(product.id)} onSave={async () => {
              if (!favorites.ready) return;
              const remove = favorites.ids.includes(product.id);
              if (savedOnly) (desktopFavorite.current?.getClientRects().length ? desktopFavorite.current : favoriteTab.current)?.focus();
              if (await favorites.toggle(product.id)) {
                setFavoriteNotice(remove ? `Убрано из избранного. ${product.title}` : `${product.title} в избранном`);
              }
            }} onOpen={() => openProduct(product, matched?.id)}
            onQuickAdd={() => quickAdd(product.id)} cartReady={cart.ready} single={products.length === 1}
            fullCart={notice?.inlineId === product.id && cart.items.length >= MAX_LINES && !quantities.has(product.variants[0]?.id)
              ? { limit: MAX_LINES, open: openCart } : undefined}
            quantity={quantities.get(product.variants[0]?.id)} maximum={MAX_QUANTITY}
            onQuantity={delta => void changeQuantity(product.variants[0].id, delta)} />)}
        </div> : <div className={s.empty}>
          <ShopIcon name={savedOnly ? "heart" : products.length ? "search" : "bag"} size={26} />
          <h3>{savedOnly ? "В избранном пока ничего нет" : products.length ? "Ничего не найдено" : "Товаров пока нет"}</h3>
          {savedOnly ? <>
            <p>Отметьте товар сердцем, чтобы сохранить его здесь.</p>
            <button className="secondary-button" onClick={() => goToProducts(false)}>В каталог</button>
          </> : products.length > 0 && <p>Измените запрос или сбросьте фильтры.</p>}
        </div>}
      </section>
      <footer className={s.footer}>
        {preview ? <span>Витрина на Harzha</span> : <a href="/">Витрина на Harzha</a>}
        {demo && <span>Демо-витрина «{shop.name}». Заказ не отправляется.</span>}
      </footer>
      {(delivery || panel) && <Sheet title={title} onClose={() => {
        closePanel();
        setDelivery(false);
        if (delivery || panel === "cart") restoreVisibleButton(delivery ? "[data-delivery]" : "[data-cart]");
      }}>
        {delivery && <p className={s.conditions}>{shop.deliveryInfo}</p>}
        {notice && (notice.error || !externalCartChanged) && !delivery && <p role={notice.error ? "alert" : "status"} className={s.notice} data-error={Boolean(notice.error)}>
          <ShopIcon name={notice.error ? "alert" : "check"} size={18} />{notice.text}
        </p>}
        {panel === "product" && selected && <VariantPicker key={selected.id} preferredId={preferredId}
          product={selected} onAdd={add} />}
        {panel === "cart" && !delivery && <>
          <div className={s.cartUpdate} ref={cartUpdate} role="status" tabIndex={-1}>
            {externalCartChanged && <span key={cart.revision}>{cart.items.length
              ? "Корзина изменилась в другой вкладке. Проверьте её и подготовьте заказ снова."
              : "Корзина изменилась в другой вкладке. Теперь она пуста."}</span>}
          </div>
          <CartPanel key={cart.revision} isCurrent={cart.isCurrent} demo={demo || isolated} items={cart.items} products={products}
            onVariant={replaceVariant} onPrepare={acknowledgeCart}
            shop={isolated ? { ...shop, whatsappPhone: undefined, telegramUsername: undefined } : shop} onChange={changeQuantity} />
        </>}
      </Sheet>}
    </div>
  </Root>;
}
