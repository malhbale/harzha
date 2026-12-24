const rublesFormatter = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 2,
});

export const formatRubles = (kopecks: number): string =>
  rublesFormatter.format(kopecks / 100);

const compactRubles = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatCompactRubles = (kopecks: number): string =>
  kopecks % 100 ? formatRubles(kopecks) : compactRubles.format(kopecks / 100);
