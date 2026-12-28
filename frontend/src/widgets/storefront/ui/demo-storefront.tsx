"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Appearance } from "@/shared/model/appearance";
import { MAX_LINES, MAX_QUANTITY } from "@/entities/cart";
import type { Shop } from "@/entities/shop";
import { ProductCard, type Product } from "@/entities/product";
import { CartPanel } from "@/features/checkout";
import { VariantPicker } from "@/features/select-variant";
import { CatalogImage } from "@/shared/ui/catalog-image";
import { Sheet } from "@/shared/ui/sheet";
import { HarzhaLogo } from "@/shared/ui/harzha-logo";
import { useFavorites } from "../model/use-favorites";
import { useStorefront } from "../model/use-storefront";
import type { PreviewAction } from "../model/presentation";
import { AppliedCatalogFilters, CatalogFilters, CatalogFilterTrigger } from "./catalog-filters";
import { StorefrontCover } from "./storefront-cover";
import { ShopIcon } from "./shop-icon";
import s from "./demo-storefront.module.css";

interface Props {
  shop: Shop;
  products: Product[];
  categoryOrder?: string[];
  initialTheme?: "light" | "dark";
  appearance?: Appearance;
  preview?: boolean;
  previewAction?: PreviewAction;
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

// Enlarged text can switch the preview between a phone, tablet and desktop
// layout. Measure the sticky element in the preview's own scroll container.
function previewHeader(bar: HTMLElement | null) {
  return [bar, bar?.parentElement].find(element => element && getComputedStyle(element).position === "sticky");
}

export function DemoStorefront({ shop, products, categoryOrder, initialTheme, appearance, preview = false, previewAction,
  unpublished = false }: Props) {
  const demo = !appearance;
  const presentation = appearance?.presentation;
  const announcement = presentation?.announcement.trim();
  const showCover = presentation?.coverMode !== "hidden";
  const isolated = preview || unpublished;
  const {
    cart, count, changeQuantity, replaceVariant, categories, category, setCategory,
    preferences, setPreferences, applyFilters,
    facets, filters, setFilters, query, setQuery, hasCriteria, resetFilters, countMatches,
    filtered, selected, preferredId, panel, notice, externalCartChanged, acknowledgeCart,
    openProduct, openCart, closePanel, add, quickAdd,
  } = useStorefront(shop, products, isolated, categoryOrder);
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
  const topBar = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const catalog = useRef<HTMLElement>(null);
  const categoryRail = useRef<HTMLDivElement>(null);
  const desktopFavorite = useRef<HTMLButtonElement>(null);
  const compactMenu = useRef<HTMLDivElement>(null);
  const favoriteTab = useRef<HTMLButtonElement>(null);
  const cartUpdate = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const rail = categoryRail.current;
    if (!rail) return;
    function reveal() {
      if (!rail || rail.scrollWidth <= rail.clientWidth) return;
      const focused = document.activeElement;
      const button = focused instanceof HTMLButtonElement && rail.contains(focused)
        ? focused : rail.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (button) revealCategory(button);
    }
    const observer = new ResizeObserver(reveal);
    observer.observe(rail);
    reveal();
    return () => observer.disconnect();
  }, [categories, category, savedOnly]);
  useLayoutEffect(() => {
    const screen = surface.current?.parentElement;
    if (!preview || !previewAction || !screen) return;
    const { kind, target } = previewAction;
    if (kind === "edit") {
      setSavedOnly(false);
      setAlternate(false);
      resetFilters();
    }

    // The mobile editor hides the preview while settings are open. Execute
    // this command once when visible, never replay a previous edit on return.
    let pending: ResizeObserver | undefined;
    const reveal = () => {
      if (!screen.clientHeight) {
        if (!pending) {
          pending = new ResizeObserver(reveal);
          pending.observe(screen);
        }
        return;
      }
      pending?.disconnect();
      const section = target === "products" ? catalog.current : null;
      const anchor = kind === "edit" ? section?.querySelector("article") ?? section : section;
      const offset = (previewHeader(topBar.current)?.offsetHeight ?? 0) + 12;
      const top = anchor ? screen.scrollTop + anchor.getBoundingClientRect().top - screen.getBoundingClientRect().top - offset : 0;
      screen.scrollTo({ top, behavior: "instant" });
    };
    const frame = requestAnimationFrame(reveal);
    return () => {
      cancelAnimationFrame(frame);
      pending?.disconnect();
    };
  }, [preview, previewAction, resetFilters]);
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
        const offset = (previewHeader(topBar.current)?.offsetHeight ?? 0) + screen.clientTop;
        screen.scrollBy({ top: target.getBoundingClientRect().top - screen.getBoundingClientRect().top - offset, behavior });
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

  function revealPreviewFocus(field: HTMLElement) {
    if (!preview || !field.matches(":focus-visible") || field.closest("dialog")) return;
    requestAnimationFrame(() => {
      if (field !== document.activeElement) return;
      const screen = surface.current?.parentElement;
      const header = previewHeader(topBar.current);
      if (!screen || header?.contains(field) || compactMenu.current?.contains(field)) return;
      const menu = compactMenu.current?.getBoundingClientRect();
      const start = screen.getBoundingClientRect().top + screen.clientTop;
      const top = start + (header?.offsetHeight ?? 0) + 8;
      const bottom = (menu && menu.width >= screen.clientWidth / 2 ? menu.top : start + screen.clientHeight) - 8;
      if (bottom <= top) return;
      const card = field.closest("article")?.getBoundingClientRect();
      const target = card && card.height <= bottom - top ? card : field.getBoundingClientRect();
      const shift = target.top < top || target.height > bottom - top
        ? target.top - top : Math.max(0, target.bottom - bottom);
      if (shift) screen.scrollBy({ top: shift, behavior: "instant" });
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
  const hasCover = !savedOnly && showCover && Boolean(appearance?.cover);
  const priorityPhotoId = !demo && !preview && !hasCover ? visible.find(({ product }) => product.image)?.product.id : undefined;

  return <Root ref={element => { surface.current = element; }} className={s.surface} data-theme={theme}
    data-palette={theme ?? "system"} data-accent={appearance?.accent ?? "coral"} data-preview={preview}
    data-custom={Boolean(background)}
    style={background ? { "--paper": background } as CSSProperties : undefined}>
    <div className={s.store} onFocusCapture={preview ? event => revealPreviewFocus(event.target) : undefined}>
      <nav className={s.header} aria-label="Разделы магазина">
        <div ref={topBar} className={s.topBar}>
          <div className={s.mast}>
            <div className={s.identity}>
              {appearance?.logo && <CatalogImage src={appearance.logo} alt="" sizes="clamp(36px, 5vw, 48px)"
                maxWidth={192} loading="eager" />}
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
        <div className={`${s.nav} ${s.compact}`} ref={compactMenu}>
          {catalogTab}{favoriteButton(false)}{deliveryTab}{cartTab}
        </div>
        {savedProducts.length > 0 && <span className="sr-only" id={savedCountId}>{productCount(savedProducts.length)}</span>}
        <p className="sr-only" role="status">{favoriteNotice}</p>
        <p className="sr-only" role="status">{!panel && !notice?.error && notice?.text}</p>
      </nav>
      {filterOpen && <CatalogFilters facets={facets} selection={filters} preferences={preferences}
        onChange={applyFilters} countMatches={countMatches} onClose={() => {
          setFilterOpen(false);
          restoreVisibleButton("[data-filter-trigger] button");
        }} />}
      {!savedOnly && !demo && <div className={s.intro}>
        {announcement && <p className={s.announcement}>{announcement}</p>}
        {showCover && (appearance.cover
          ? <StorefrontCover key={JSON.stringify([appearance.cover, appearance.headline, presentation?.coverMode, presentation?.coverFocus])}
              appearance={{ ...appearance, cover: appearance.cover }} products={products} preview={preview}
              onOpen={openProduct} onProducts={() => goToProducts(false)} />
          : appearance.headline && <p className={s.headline}>{appearance.headline}</p>)}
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
          {!savedOnly && categories.length > 1 && <div ref={categoryRail} className={s.categories} role="group" aria-label="Категории товаров">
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
        {visible.length > 0 ? <div className={s.grid} data-single={products.length === 1} data-layout={presentation?.layout}>
          {visible.map(({ product, matched }) => <ProductCard key={product.id} product={product} matched={matched} presentation={presentation}
            prioritizePhoto={priorityPhotoId === product.id}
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
