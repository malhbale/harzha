import { cookies } from "next/headers";
import "@fontsource-variable/manrope";
import "@fontsource/cormorant-garamond/500-italic.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/_app/styles/globals.css";

export const metadata: Metadata = {
  title: "Harzha — твой магазин в одной ссылке",
  description: "Мобильные витрины для магазинов.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const mode = (await cookies()).get("harzha-mode")?.value;
  return <html lang="ru" data-mode={mode === "light" || mode === "dark" ? mode : undefined}><body>{children}</body></html>;
}
