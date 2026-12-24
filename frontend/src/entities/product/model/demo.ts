import type { Product } from "./types.ts";

export const demoProducts: Product[] = [
  {
    id: "shirt", image: "/demo/shirt.webp", gallery: ["/demo/lookbook/shirt-cover.webp"], sku: "104", title: "Рубашка из льна",
    description: "Свободный крой и лёгкая ткань.",
    category: "Рубашки", priceKopecks: 390000, tone: "#e7e1d5",
    variants: [
      { id: "shirt-white-s", size: "S", color: "Молочный", swatch: "#fffaf0", inStock: true },
      { id: "shirt-white-m", size: "M", color: "Молочный", swatch: "#fffaf0", inStock: true },
      { id: "shirt-black-s", size: "S", color: "Чёрный", swatch: "#272522", inStock: true },
      { id: "shirt-black-m", size: "M", color: "Чёрный", swatch: "#272522", inStock: false },
    ],
  },
  {
    id: "trousers", image: "/demo/trousers.webp", sku: "205", title: "Прямые брюки",
    description: "Высокая посадка, прямой силуэт.",
    category: "Брюки", priceKopecks: 450000, tone: "#c5beb0",
    variants: [
      { id: "trousers-black-s", size: "S", color: "Чёрный", swatch: "#272522", inStock: true },
      { id: "trousers-black-m", size: "M", color: "Чёрный", swatch: "#272522", inStock: true },
    ],
  },
  {
    id: "top", image: "/demo/top.webp", sku: "301", title: "Хлопковый топ",
    description: "Мягкий хлопок, лаконичный силуэт.",
    category: "Топы", priceKopecks: 190000, tone: "#e5e6df",
    variants: [
      { id: "top-milk-s", size: "S", color: "Молочный", swatch: "#fffaf0", inStock: true },
      { id: "top-milk-m", size: "M", color: "Молочный", swatch: "#fffaf0", inStock: false },
    ],
  },
  {
    id: "dress", image: "/demo/dress.webp", gallery: ["/demo/lookbook/dress-cover.webp"], sku: "417", title: "Платье миди",
    description: "Длина миди и свободная посадка.",
    category: "Платья", priceKopecks: 590000, tone: "#d9c8b9",
    variants: [
      { id: "dress-beige-m", size: "M", color: "Бежевый", swatch: "#c5a88a", inStock: true },
      { id: "dress-beige-l", size: "L", color: "Бежевый", swatch: "#c5a88a", inStock: true },
    ],
  },
];
