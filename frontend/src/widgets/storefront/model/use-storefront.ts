import { useCallback, useState } from "react";
import type { Shop } from "@/entities/shop";
import type { Product } from "@/entities/product";
import { filterProducts } from "./filter";
import { useCart, MAX_LINES, MAX_QUANTITY } from "@/entities/cart";

export function useStorefront(shop: Shop, products: Product[], preview = false) {
  const cart = useCart(shop.slug, !preview);
  const [selectedCategory, setCategory] = useState("Все");
  const [query, setQuery] = useState("");
  const [selectedSize, setSize] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const [panel, setPanel] = useState<"cart" | "product" | null>(null);
  const [notice, setNotice] = useState("");
  const categories = [...new Set(products.map((product) => product.category))];
  const category = categories.includes(selectedCategory) ? selectedCategory : "Все";
  const sizes = [...new Set(products.flatMap(product => product.variants.flatMap(v => v.inStock && v.size ? [v.size] : [])))];
  const size = sizes.includes(selectedSize) ? selectedSize : "";
  const filtered = filterProducts(products, category, query, size);
  function resetFilters() {
    setQuery("");
    setSize("");
    setCategory("Все");
  }
  const count = cart.items.reduce((total, item) => total + item.quantity, 0);
  const openCart = () => { setPanel("cart"); setNotice(""); };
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
    sizes, size, setSize, query, setQuery, resetFilters,
    filtered, selected, panel, notice, openProduct, openCart, closePanel, add,
  };
}
