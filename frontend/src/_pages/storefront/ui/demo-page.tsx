import { cookies } from "next/headers";
import { demoShop } from "@/entities/shop";
import { demoProducts } from "@/entities/product";
import { DemoStorefront } from "@/widgets/storefront";

export async function DemoPage() {
  const preference = (await cookies()).get("harzha-demo-theme")?.value;
  return <DemoStorefront shop={demoShop} products={demoProducts} initialTheme={preference === "light" ? "light" : "dark"} />;
}
