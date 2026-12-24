import { PlatformHeader } from "@/shared/ui/platform-header";
import s from "./auth.module.css";
import { redirect } from "next/navigation";
import { Dashboard } from "./dashboard";
import { currentShop, store } from "@/entities/seller";
import { SellerForm } from "./form";
import { messages, type Failure } from "./messages";

type AuthPageProps = {searchParams:Promise<{error?:string|string[]}>};
async function SellerPage({register=false,searchParams}:AuthPageProps & {register?:boolean}) {
  if(await currentShop()) redirect("/dashboard");
  const code=(await searchParams)?.error;
  const error=typeof code==="string" && Object.hasOwn(messages,code) ? messages[code as Failure] : "";
  return <main className="home-shell">
    <PlatformHeader />
    <section className={s.card}>
      <div className={s.photo} aria-hidden="true" />
      <SellerForm register={register} initialError={error}/>
    </section>
  </main>;
}
export function RegisterPage(props:AuthPageProps){return <SellerPage register searchParams={props.searchParams}/>;}
export function LoginPage(props:AuthPageProps){return <SellerPage searchParams={props.searchParams}/>;}
export async function DashboardPage() {
  const owner = await currentShop();
  if (!owner) redirect("/login");
  const { catalog } = store();
  return <Dashboard key={owner} owner={owner} initial={{
    items: catalog.editorItems(owner), published: catalog.published(owner), appearance: catalog.appearance(owner),
    categories: catalog.categories(owner), settings: catalog.settings(owner),
  }} />;
}
