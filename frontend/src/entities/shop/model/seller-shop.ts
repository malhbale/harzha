import type { ShopSettings } from "@/shared/model/appearance";
import type { Shop } from "./types";

export function sellerShop(name: string, settings?: ShopSettings): Shop {
  return {
    name, slug: name,
    description: settings?.description ?? "",
    deliveryInfo: settings?.deliveryInfo || "Условия доставки и оплаты уточняются у продавца.",
    whatsappPhone: settings?.whatsappPhone || undefined,
    telegramUsername: settings?.telegramUsername || undefined,
  };
}
