import Link from "next/link";
import { currentShop, store } from "@/entities/seller";
import { notFound } from "next/navigation";
import { demoShop, sellerShop } from "@/entities/shop";
import { DemoPage } from "./demo-page";
import { Storefront } from "@/widgets/storefront";

export async function StorefrontPage({ params }: { params: Promise<{ shopSlug: string }> }) {
  const { shopSlug } = await params;
  if (shopSlug !== demoShop.slug) {
    const owner=await currentShop()===shopSlug;
    const catalog=store().catalog;
    const live=catalog.published(shopSlug);
    if (!live && !owner) notFound();
    const products=catalog.list(shopSlug);
    return <>
      {owner && <header className="home-shell home-header"><Link href="/dashboard">← В кабинет</Link>{live?"Опубликовано":"Черновик"}</header>}
      <Storefront key={shopSlug} shop={sellerShop(shopSlug, catalog.settings(shopSlug))} unpublished={!live} products={products} appearance={catalog.appearance(shopSlug)} />
    </>;
  }
  return <DemoPage />;
}
