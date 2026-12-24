import { useCallback, useState } from "react";
import type { Shop } from "@/entities/shop";
import type { Product } from "@/entities/product";
import { useCart, MAX_LINES, MAX_QUANTITY } from "@/entities/cart";

export function useStorefront(shop: Shop, products: Product[]) {
  const cart = useCart(shop.slug);
  const [category, setCategory] = useState("Все");
  const [size, setSize] = useState("Все");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const [panel, setPanel] = useState<"cart" | "product" | null>(null);
  const [notice, setNotice] = useState("");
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
    cart, count, changeQuantity, categories, category, setCategory, sizes, size, setSize, query, setQuery,
    filtered, numberOfProducts, productCountLabel, selected, panel, notice, openProduct, openCart, closePanel, add,
  };
}
