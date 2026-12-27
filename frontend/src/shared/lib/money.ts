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

// An editable amount has no currency symbol or grouping separators.
export function priceInput(kopecks?: number): string {
  if (kopecks === undefined) return "";
  const fraction = kopecks % 100;
  const rubles = String(Math.trunc(kopecks / 100));
  return fraction ? rubles + "," + String(fraction).padStart(2, "0") : rubles;
}

// Parse the integer and fraction separately. An empty optional override is
// handled by its caller, while the base price must be strictly positive.
export function parsePrice(raw: string): number | undefined {
  const match = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(raw.trim());
  if (!match) return;
  const amount = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return amount > 0 ? amount : undefined;
}
