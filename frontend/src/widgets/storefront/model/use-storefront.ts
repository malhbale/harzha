import { useCallback, useState } from "react";
import type { Shop } from "@/entities/shop";
import type { Product } from "@/entities/product";
import { useCart, MAX_LINES, MAX_QUANTITY } from "@/entities/cart";

export function useStorefront(shop: Shop, products: Product[], preview = false) {
  const cart = useCart(shop.slug, !preview);
  const [selectedCategory, setCategory] = useState("Все");
  const [selected, setSelected] = useState<Product | null>(null);
  const [panel, setPanel] = useState<"cart" | "product" | null>(null);
  const [notice, setNotice] = useState("");
  const categories = [...new Set(products.map((product) => product.category))];
  const category = categories.includes(selectedCategory) ? selectedCategory : "Все";
  const filtered = category === "Все" ? products : products.filter(product => product.category === category);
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
  const changeQuantity = (id: string, quantity: number) => {
    setNotice("");
    cart.change(id, quantity);
  };
  return {
    cart, count, changeQuantity, categories, category, setCategory,
    filtered, selected, panel, notice, openProduct, openCart, closePanel, add,
  };
}
