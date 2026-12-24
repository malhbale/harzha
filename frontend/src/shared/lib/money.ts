const rublesFormatter = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 2,
});

export const formatRubles = (kopecks: number): string =>
  rublesFormatter.format(kopecks / 100);
