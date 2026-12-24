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

// Keep the original clothing IDs for saved favourites and carts at /demo.
export const showcaseProducts: Product[] = [
  {
    id: "coffee", sku: "C-250", title: "Кофе Серра", category: "Кофе",
    description: "Бразильская арабика с нотами фундука и карамели.",
    image: "/demo/coffee.webp", tone: "#e5c4a4", priceKopecks: 74000,
    attributes: [{ name: "Обжарка", value: "Средняя" }],
    options: [
      { id: "weight", name: "Вес", unit: "г", values: [{ id: "small", value: "250" }, { id: "large", value: "500" }] },
      { id: "grind", name: "Помол", values: [{ id: "whole", value: "Зерно" }, { id: "filter", value: "Фильтр" }] },
    ],
    variants: [
      { id: "coffee-250-whole", valueIds: ["small", "whole"], inStock: true },
      { id: "coffee-500-whole", valueIds: ["large", "whole"], priceKopecks: 129000, inStock: true },
      { id: "coffee-250-filter", valueIds: ["small", "filter"], inStock: true },
      { id: "coffee-500-filter", valueIds: ["large", "filter"], priceKopecks: 129000, inStock: false },
    ],
  },
  {
    id: "book", sku: "B-18", title: "Северные тропы", category: "Книги",
    description: "Книга о пеших маршрутах по лесам и озёрам Карелии. Внутри карты и фотографии.",
    image: "/demo/book.webp", tone: "#c5cfbb", priceKopecks: 159000,
    attributes: [
      { name: "Автор", value: "Лев Поляков" },
      { name: "Издательство", value: "Перевал" },
      { name: "Переплёт", value: "Твёрдый" },
    ],
    options: [],
    variants: [{ id: "book-north", inStock: true }],
  },
  {
    id: "laptop", sku: "V-14", title: "Ноутбук Vector 14", category: "Техника",
    description: "Лёгкий корпус из алюминия и матовый экран с диагональю 14 дюймов.",
    image: "/demo/laptop.webp", tone: "#c5dff5", priceKopecks: 6990000,
    attributes: [{ name: "Процессор", value: "Север X2" }],
    options: [
      { id: "ram", name: "Память", unit: "ГБ", values: [{ id: "16", value: "16" }, { id: "32", value: "32" }] },
      { id: "disk", name: "Накопитель", values: [{ id: "512", value: "512 ГБ" }, { id: "1024", value: "1 ТБ" }] },
    ],
    variants: [
      { id: "vector-16-512", valueIds: ["16", "512"], inStock: true },
      { id: "vector-16-1024", valueIds: ["16", "1024"], priceKopecks: 7590000, inStock: true },
      { id: "vector-32-1024", valueIds: ["32", "1024"], priceKopecks: 8990000, inStock: true },
    ],
  },
  {
    id: "cup", sku: "K-09", title: "Кружка «Солнце»", category: "Дом",
    description: "Кремовая глазурь внутри и широкая ручка. Можно мыть в посудомоечной машине.",
    image: "/demo/ceramic.webp", tone: "#eedfce", priceKopecks: 125000,
    attributes: [{ name: "Объём", value: "350", unit: "мл" }, { name: "Материал", value: "Керамика" }],
    options: [],
    variants: [{ id: "cup-sun", inStock: true }],
  },
  ...demoProducts.map(item => ({ ...item, category: "Одежда" })),
];
