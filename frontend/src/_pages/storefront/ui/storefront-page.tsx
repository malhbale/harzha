import Link from "next/link";
import { currentShop, store } from "@/entities/seller";
import { notFound } from "next/navigation";
import { demoShop, sellerShop } from "@/entities/shop";
import { DemoPage } from "./demo-page";
import { Storefront } from "@/widgets/storefront";

export async function StorefrontPage({ params }: { params: Promise<{ shopSlug: string }> }) {
  const { shopSlug } = await params;
  if (shopSlug !== demoShop.slug) {
    const owner = await currentShop() === shopSlug;
    const snapshot = store().catalog.storefrontSnapshot(shopSlug, owner);
    if (!snapshot) notFound();
    const { published, settings, appearance, products, categoryOrder } = snapshot;
    return <>
      {owner && <header className="home-shell home-header"><Link href="/dashboard">← В кабинет</Link>{published ? "Опубликовано" : "Черновик"}</header>}
      <Storefront key={shopSlug} shop={sellerShop(shopSlug, settings)} unpublished={!published}
        products={products} appearance={appearance} categoryOrder={categoryOrder} />
    </>;
  }
  return <DemoPage />;
}
