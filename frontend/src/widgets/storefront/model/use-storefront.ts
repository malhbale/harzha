import { useCallback, useMemo, useState } from "react";
import type { Shop } from "@/entities/shop";
import type { Product } from "@/entities/product";
import { catalogFacets, catalogMatches, retainCatalogFilters, type CatalogSelection } from "./filter";
import { useCart, MAX_LINES, MAX_QUANTITY } from "@/entities/cart";
import { normalizeText } from "@/shared/model/product";

export function useStorefront(shop: Shop, products: Product[], preview = false) {
  const cart = useCart(shop.slug, !preview);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedFilters, setFilters] = useState<CatalogSelection>({});
  const [selection, setSelection] = useState<{ productId: string; preferredId?: string } | null>(null);
  const [panel, setPanel] = useState<"cart" | "product" | null>(null);
  const [notice, setNotice] = useState("");
  const categories = [...new Set(products.map((product) => product.category))];
  const category = selectedCategory !== null && categories.includes(selectedCategory) ? selectedCategory : null;
  const facets = useMemo(() => catalogFacets(products, category), [products, category]);
  const filters = useMemo(() => retainCatalogFilters(selectedFilters, facets), [selectedFilters, facets]);
  const hasCriteria = !!normalizeText(query) || Object.keys(filters).length > 0;
  const filtered = useMemo(() => catalogMatches(products, category, query, filters), [products, category, query, filters]);
  const selected = products.find(product => product.id === selection?.productId);
  function setCategory(next: string | null) {
    setSelectedCategory(next);
    setFilters(retainCatalogFilters(filters, catalogFacets(products, next)));
  }
  function resetFilters() {
    setQuery("");
    setFilters({});
    setSelectedCategory(null);
  }
  const count = cart.items.reduce((total, item) => total + item.quantity, 0);
  const openCart = () => { setPanel("cart"); setNotice(""); };
  const openProduct = (product: Product, preferredId?: string) => {
    setSelection({ productId: product.id, preferredId });
    setPanel("product");
    setNotice("");
  };
  const add = (variantId: string) => {
    if (!selected?.variants.some(variant => variant.id === variantId && variant.inStock)) return;
    const existing = cart.items.find((item) => item.variantId === variantId);
    if ((!existing && cart.items.length >= MAX_LINES) || (existing && existing.quantity >= MAX_QUANTITY)) {
      setNotice("Достигнут лимит корзины.");
      return;
    }
    cart.add(variantId);
    setNotice("Товар добавлен в корзину");
    setPanel("cart");
  };

  const closePanel = useCallback(() => { setPanel(null); setNotice(""); }, []);
  const replaceVariant = (previous: string, next: string) => {
    setNotice("");
    cart.replaceVariant(previous, next);
  };
  const changeQuantity = (id: string, quantity: number) => {
    setNotice("");
    cart.change(id, quantity);
  };
  return {
    cart, count, changeQuantity, replaceVariant, categories, category, setCategory,
    facets, filters, setFilters, query, setQuery, hasCriteria, resetFilters,
    filtered, selected, preferredId: selection?.preferredId, panel, notice, openProduct, openCart, closePanel, add,
  };
}
