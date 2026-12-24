import type { Metadata } from "next";
import { demoShop } from "@/entities/shop";

export { StorefrontPage as default } from "@/_pages/storefront";

export async function generateMetadata({ params }: { params: Promise<{ shopSlug: string }> }): Promise<Metadata> {
  const { shopSlug } = await params;
  if (shopSlug !== demoShop.slug) return {};
  return {
    title: `${demoShop.name} — Лукбук`,
    description: demoShop.description,
    icons: { icon: "/demo/mila.svg" },
  };
}
