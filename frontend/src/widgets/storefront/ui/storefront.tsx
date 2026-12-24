"use client";

import { useEffect, useRef, useState } from "react";
import type { Shop } from "@/entities/shop";
import { ProductCard, ProductPhoto, type Product } from "@/entities/product";
import { useCart, MAX_LINES, MAX_QUANTITY } from "@/entities/cart";
import { VariantPicker } from "@/features/select-variant";
import { CartPanel } from "@/features/checkout";

export function Storefront({ shop, products }: { shop: Shop; products: Product[] }) {
  const initials = shop.name.length > 5 ? shop.name.slice(0,2).toUpperCase() : shop.name;
  const cart = useCart(shop.slug);
  const [category, setCategory] = useState("Все");
  const [size, setSize] = useState("Все");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<Product | null>(null);
  const [panel, setPanel] = useState<"cart" | "product" | null>(null);
  const [notice, setNotice] = useState("");
  const catalogRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const categories = [...new Set(products.map((product) => product.category))];
  const sizes = [...new Set(products.flatMap((product) => product.variants.map((variant) => variant.size)))];
  const normalizedQuery = query.trim().toLocaleLowerCase("ru-RU");
  const filtered = products.filter((product) =>
    (category === "Все" || product.category === category) &&
    (size === "Все" || product.variants.some((variant) => variant.inStock && variant.size === size)) &&
    (!normalizedQuery || `${product.title} ${product.description} ${product.sku} ${product.category}`.toLocaleLowerCase("ru-RU").includes(normalizedQuery)));
  const count = cart.items.reduce((total, item) => total + item.quantity, 0);
  const numberOfProducts = filtered.length;
  const productCountLabel = numberOfProducts % 10 === 1 && numberOfProducts % 100 !== 11
    ? "товар" : [2, 3, 4].includes(numberOfProducts % 10) && ![12, 13, 14].includes(numberOfProducts % 100) ? "товара" : "товаров";

  useEffect(() => {
    if (!panel && !menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setPanel(null); setMenuOpen(false); setNotice(""); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, menuOpen]);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!panel) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [panel]);

  const scrollToCatalog = () => {
    setMenuOpen(false);
    catalogRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const selectCategory = (name: string, scroll = false) => {
    setCategory(name);
    if (scroll) scrollToCatalog();
  };

  const openCart = () => { setMenuOpen(false); setPanel("cart"); setNotice(""); };
  const openProduct = (product: Product) => { setSelected(product); setPanel("product"); setNotice(""); };
  const add = (variantId: string) => {
    const existing = cart.items.find((item) => item.variantId === variantId);
    if ((!existing && cart.items.length >= MAX_LINES) || (existing && existing.quantity >= MAX_QUANTITY)) {
      setNotice("Достигнут лимит корзины.");
      return;
    }
    cart.add(variantId);
    setNotice("Товар добавлен в корзину");
    setPanel("cart");
  };
  const whatsapp = shop.whatsappPhone?.replace(/[+\s()-]/g, "");
  const telegram = shop.telegramUsername?.trim().replace(/^@/, "");

  return (
    <main className="store-shell">
      <header className="store-header">
        <a className="store-wordmark" href="#shop-top" aria-label={`${shop.name} — в начало`}>{shop.name}<span>.</span></a>
        <div className="header-actions">
          <button type="button" className="cart-trigger" onClick={openCart} disabled={!cart.ready} aria-label={`Корзина, товаров: ${count}`}>
            <span className="bag-icon" aria-hidden="true" />
            {count > 0 && <span className="cart-count">{count}</span>}
          </button>
          <button type="button" className="header-menu-button" aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"} aria-expanded={menuOpen} aria-controls="store-menu" onClick={() => setMenuOpen((open) => !open)}><span className="menu-icon" aria-hidden="true" /></button>
        </div>
        {menuOpen && <nav className="store-menu" id="store-menu" aria-label="Меню магазина">
          <button type="button" onClick={scrollToCatalog}>Каталог</button>
          <a href="#delivery" onClick={() => setMenuOpen(false)}>Доставка и контакты</a>
          <button type="button" onClick={openCart} disabled={!cart.ready}>Корзина</button>
        </nav>}
      </header>

      <section className="shop-profile" id="shop-top" aria-label="О магазине">
        <div className="shop-cover" aria-hidden="true">
          <div className="cover-brand"><span>{initials}</span><span className="cover-line" /></div>
          <div className="cover-photo-grid">{products.slice(0, 3).map((product) => <ProductPhoto key={product.id} product={product} decorative />)}</div>
        </div>
        <div className="profile-content">
          <div className="profile-info">
            <div className="shop-avatar" aria-hidden="true">{initials}</div>
            <div className="shop-profile-copy"><h1>{shop.name}</h1><p>{shop.description}</p></div>
            <div className="profile-stat"><strong>{products.length}</strong><span>позиций</span></div>
          </div>
          <div className="shop-info-card" id="delivery">
            <div className="delivery-mark" aria-hidden="true"><span className="package-icon" /></div>
            <div><h2>Доставка и оплата</h2><p>{shop.deliveryInfo}</p></div>
          </div>
          <div className="shop-actions">
            {whatsapp && /^[1-9]\d{6,14}$/.test(whatsapp) ? <a className="primary-button" href={`https://wa.me/${whatsapp}`}>WhatsApp</a> : <button className="primary-button" type="button" onClick={scrollToCatalog}>К каталогу <span aria-hidden="true">↓</span></button>}
            {telegram && /^[A-Za-z0-9_]{5,32}$/.test(telegram) ? <a className="secondary-button" href={`https://t.me/${telegram}`}>Telegram</a> : <button type="button" className="secondary-button" disabled={!cart.ready} onClick={openCart}>Корзина{count ? ` (${count})` : ""}</button>}
          </div>
          <nav className="category-shortcuts" aria-label="Категории товаров">
            {categories.map((name) => {
              const product = products.find((item) => item.category === name)!;
              return <button type="button" className="category-shortcut" key={name} onClick={() => selectCategory(name, true)} aria-pressed={category === name}><span className="category-photo-ring"><ProductPhoto product={product} decorative /></span><span>{name}</span></button>;
            })}
          </nav>
        </div>
      </section>

      <section className="catalog-section" id="catalog" ref={catalogRef} aria-label="Каталог">
        <div className="catalog-controls">
          <div className="catalog-nav">
            <button type="button" className="search-trigger" aria-label={searchOpen ? "Закрыть поиск" : "Поиск товаров"} aria-expanded={searchOpen} aria-controls="catalog-search" onClick={() => { setSearchOpen((open) => !open); if (searchOpen) setQuery(""); }}><span className="search-icon" aria-hidden="true" /></button>
            <div className="filter-row" aria-label="Фильтр по категории">
              {["Все", ...categories].map((name) => <button key={name} type="button" className="option" aria-pressed={category === name} onClick={() => selectCategory(name)}>{name}</button>)}
            </div>
          </div>
          {searchOpen && <div className="search-field" id="catalog-search"><input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Название или артикул" aria-label="Поиск по названию или артикулу" type="search" /></div>}
        </div>
        <div className="catalog-heading">
          <div><h2>{category === "Все" ? "Каталог" : category}</h2><span>{numberOfProducts} {productCountLabel}</span></div>
          <label className="filter-label"><span>Размер</span><select value={size} onChange={(event) => setSize(event.target.value)}>{["Все", ...sizes].map((name) => <option key={name}>{name}</option>)}</select></label>
        </div>
        <div className="catalog-grid">
          {filtered.map((product) => <ProductCard key={product.id} product={product} onSelect={() => openProduct(product)} />)}
        </div>
        {filtered.length === 0 && <p className="empty">Товары не найдены. Попробуйте изменить фильтры.</p>}
      </section>
      <footer className="store-footer"><span>{shop.name}</span><a href="/">Витрина на Harzha</a></footer>
      {panel && (
        <section className="overlay" aria-label={panel === "cart" ? "Корзина" : "Карточка товара"}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={panel === "cart" ? "Корзина" : "Товар"}>
            <div className="sheet-top"><h2>{panel === "cart" ? "Корзина" : "Товар"}</h2><button className="close-button" type="button" aria-label="Закрыть" onClick={() => { setPanel(null); setNotice(""); }}>×</button></div>
            {notice && <p role="status" className="notice">{notice}</p>}
            {panel === "product" && selected && <VariantPicker key={selected.id} product={selected} onAdd={add} />}
            {panel === "cart" && <CartPanel items={cart.items} products={products} shop={shop} onChange={cart.change} />}
          </div>
        </section>
      )}
    </main>
  );
}
