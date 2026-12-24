import type { ShopSettings } from "@/shared/model/appearance";

export function normalizeSettings(input: ShopSettings): ShopSettings | string {
  const description = input.description.trim();
  const deliveryInfo = input.deliveryInfo.trim();
  if (description.length > 300) return "Описание магазина не должно превышать 300 символов.";
  if (deliveryInfo.length > 1000) return "Условия доставки не должны превышать 1000 символов.";

  const phone = input.whatsappPhone.trim();
  const whatsappPhone = phone.replace(/\D/g, "");
  if (phone && (!/^\+?[\d\s()-]+$/.test(phone) || !/^[1-9]\d{6,14}$/.test(whatsappPhone))) {
    return "Укажите номер WhatsApp с кодом страны.";
  }

  const telegramUsername = input.telegramUsername.trim()
    .replace(/^(?:https?:\/\/)?t\.me\//i, "")
    .replace(/^@/, "")
    .toLowerCase();
  if (input.telegramUsername.trim() && !/^[a-z0-9_]{5,32}$/.test(telegramUsername)) {
    return "Укажите имя пользователя Telegram от 5 до 32 символов.";
  }

  return { description, deliveryInfo, whatsappPhone, telegramUsername };
}
