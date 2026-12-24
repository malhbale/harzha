import type { Shop } from "./types";

export function sellerShop(name: string): Shop {
  return { name, slug: name, description: "", deliveryInfo: "Условия доставки уточняются у продавца." };
}
