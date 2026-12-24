import Link from "next/link";
import { currentShop, store } from "@/entities/seller";
import { notFound } from "next/navigation";
import { demoShop } from "@/entities/shop";
import { demoProducts } from "@/entities/product";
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
      {products.length ? <Storefront shop={{name:shopSlug,slug:shopSlug,description:"",deliveryInfo:"Условия доставки уточняются у продавца."}} products={products}/> :
        <main className="home-shell"><section className="home-content"><h1 style={{overflowWrap:"anywhere"}}>{shopSlug}</h1><p>В каталоге пока нет товаров.</p></section></main>}
    </>;
  }
  return <Storefront shop={demoShop} products={demoProducts} />;
}
