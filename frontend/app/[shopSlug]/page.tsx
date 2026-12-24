import type { Metadata } from "next";
import { demoShop } from "@/entities/shop";

export { StorefrontPage as default } from "@/_pages/storefront";

export async function generateMetadata({ params }: { params: Promise<{ shopSlug: string }> }): Promise<Metadata> {
  const { shopSlug } = await params;
  if (shopSlug !== demoShop.slug) return {};
  return {
    title: `${demoShop.name} — демо-витрина Harzha`,
    description: demoShop.description,
  };
}
