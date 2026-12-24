import { cookies } from "next/headers";
import { demoShop } from "@/entities/shop";
import { showcaseProducts } from "@/entities/product";
import { DemoStorefront } from "@/widgets/storefront";

export async function DemoPage() {
  const jar = await cookies();
  const preference = jar.get("harzha-demo-theme")?.value ?? jar.get("harzha-mode")?.value;
  const initialTheme = preference === "dark" || preference === "light" ? preference : undefined;
  return <DemoStorefront shop={demoShop} products={showcaseProducts} initialTheme={initialTheme} />;
}
