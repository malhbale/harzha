export type Accent = "coral" | "olive";

export type Appearance = {
  background: string;
  accent?: Accent;
  headline?: string;
  cover?: string;
  logo?: string;
};

export type ShopSettings = {
  description: string;
  deliveryInfo: string;
  whatsappPhone: string;
  telegramUsername: string;
};
