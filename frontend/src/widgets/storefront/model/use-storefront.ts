import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Shop } from "@/entities/shop";
import type { Product } from "@/entities/product";
import {
  catalogFacets, catalogMatches, defaultPreferences, retainCatalogFilters, type CatalogPreferences, type CatalogSelection,
} from "./filter";
import { useCart } from "@/entities/cart";
import { normalizeText } from "@/shared/model/product";
import { catalogCategories } from "./presentation";

export function useStorefront(shop: Shop, products: Product[], preview = false, categoryOrder?: string[]) {
  const cart = useCart(shop.slug, !preview);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedFilters, setFilters] = useState<CatalogSelection>({});
  const [preferences, setPreferences] = useState<CatalogPreferences>(defaultPreferences);
  const [selection, setSelection] = useState<{ productId: string; preferredId?: string } | null>(null);
  const [panel, setPanel] = useState<"cart" | "product" | null>(null);
  const [cartRevisionAtOpen, setCartRevisionAtOpen] = useState(cart.revision);
  const [notice, setNotice] = useState<{ text: string; error?: boolean; inlineId?: string } | null>(null);
  const panelRequest = useRef(0);
  useEffect(() => () => { panelRequest.current++; }, [shop.slug, preview]);
  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const categories = useMemo(() => catalogCategories(products, categoryOrder), [products, categoryOrder]);
  const category = selectedCategory !== null && categories.includes(selectedCategory) ? selectedCategory : null;
  const facets = useMemo(() => catalogFacets(products, category), [products, category]);
  const filters = useMemo(() => retainCatalogFilters(selectedFilters, facets), [selectedFilters, facets]);
  const hasCriteria = !!normalizeText(query) || Object.keys(filters).length > 0;
  const filtered = useMemo(() => catalogMatches(products, category, query, filters, preferences),
    [products, category, query, filters, preferences]);
  function countMatches(draft: CatalogSelection, options: CatalogPreferences) {
    return catalogMatches(products, category, query, draft, options).length;
  }
  function applyFilters(draft: CatalogSelection, options: CatalogPreferences) {
    setFilters(draft);
    setPreferences(options);
  }
  const selected = products.find(product => product.id === selection?.productId);
  function setCategory(next: string | null) {
    setSelectedCategory(next);
    setFilters(retainCatalogFilters(filters, catalogFacets(products, next)));
  }
  const resetFilters = useCallback(() => {
    setQuery("");
    setFilters({});
    setPreferences(defaultPreferences);
    setSelectedCategory(null);
  }, []);
  const count = cart.items.reduce((total, item) => total + item.quantity, 0);
  const externalCartChanged = panel === "cart" && cart.revision !== cartRevisionAtOpen;
  const acknowledgeCart = () => setCartRevisionAtOpen(cart.revision);
  const openCart = () => {
    panelRequest.current++;
    acknowledgeCart();
    setPanel("cart");
    setNotice(null);
  };
  const openProduct = (product: Product, preferredId?: string) => {
    panelRequest.current++;
    setSelection({ productId: product.id, preferredId });
    setPanel("product");
    setNotice(null);
  };
  async function addVariant(product: Product, variantId: string, inline = false) {
    if (!cart.ready || !product.variants.some(variant => variant.id === variantId && variant.inStock)) return;
    const request = ++panelRequest.current;
    const added = await cart.add(variantId);
    if (request !== panelRequest.current) return;
    if (!added) {
      setNotice({ text: "Достигнут лимит корзины.", error: true, inlineId: inline ? product.id : undefined });
      return;
    }
    setNotice({ text: inline ? `В корзине. ${product.title}` : "Товар добавлен в корзину" });
    if (inline) return;
    acknowledgeCart();
    setPanel("cart");
  }

  function add(variantId: string) {
    if (selected) void addVariant(selected, variantId);
  }

  function quickAdd(productId: string) {
    const product = products.find(item => item.id === productId);
    if (product?.options?.length === 0 && product.variants.length === 1) void addVariant(product, product.variants[0].id, true);
  }

  const closePanel = useCallback(() => {
    panelRequest.current++;
    setPanel(null);
    setNotice(null);
  }, []);
  async function applyCartEdit(edit: () => Promise<boolean>) {
    const request = panelRequest.current;
    setNotice(null);
    const changed = await edit();
    if (changed && request === panelRequest.current) {
      setCartRevisionAtOpen(acknowledged => Math.max(acknowledged, cart.revision));
    }
    return changed;
  }
  const replaceVariant = (previous: string, next: string) => applyCartEdit(() => cart.replaceVariant(previous, next));
  const changeQuantity = (id: string, delta: 1 | -1 | "remove") => applyCartEdit(() => cart.change(id, delta));
  return {
    cart, count, changeQuantity, replaceVariant, categories, category, setCategory,
    preferences, setPreferences, applyFilters,
    facets, filters, setFilters, query, setQuery, hasCriteria, resetFilters, countMatches,
    filtered, selected, preferredId: selection?.preferredId, panel, notice, externalCartChanged, acknowledgeCart,
    openProduct, openCart, closePanel, add, quickAdd,
  };
}
