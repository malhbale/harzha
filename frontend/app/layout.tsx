import { cookies } from "next/headers";
import "@fontsource-variable/manrope";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/_app/styles/globals.css";

export const metadata: Metadata = {
  title: "Harzha — магазин в одной ссылке",
  description: "Создайте витрину для любых товаров и принимайте заказы в WhatsApp или Telegram. Покупателю не нужна регистрация.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const mode = (await cookies()).get("harzha-mode")?.value;
  return <html lang="ru" data-mode={mode === "light" || mode === "dark" ? mode : undefined}><body>{children}</body></html>;
}
