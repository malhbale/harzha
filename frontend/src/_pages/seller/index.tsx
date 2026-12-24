import Link from "next/link";
import { redirect } from "next/navigation";
import { Inventory } from "./inventory";
import { currentShop, store } from "@/entities/seller";
import { SellerForm } from "./form";
import { logout } from "./actions";

import { messages, type Failure } from "./messages";

type AuthPageProps = {searchParams:Promise<{error?:string|string[]}>};
async function SellerPage({register=false,dashboard=false,searchParams}:Partial<AuthPageProps> & {register?:boolean;dashboard?:boolean}) {
  const name=await currentShop();
  if(dashboard && !name) redirect("/login");
  if(!dashboard && name) redirect("/dashboard");
  const code=(await searchParams)?.error;
  const error=typeof code==="string" && Object.hasOwn(messages,code) ? messages[code as Failure] : "";
  return <main className="home-shell seller-shell">
    <header className="home-header">
      <Link href="/" className="harzha-logo">harzha.</Link>
      {name && <form action={logout}><button>Выйти</button></form>}
    </header>
    {name ? <Inventory owner={name} initial={store().catalog.list(name,true)} live={store().catalog.published(name)}/> :
      <section className="seller-card">
        <div className="seller-photo" aria-hidden="true"/>
        <SellerForm register={register} initialError={error}/>
      </section>}
  </main>;
}
export function RegisterPage(props:AuthPageProps){return <SellerPage register searchParams={props.searchParams}/>;}
export function LoginPage(props:AuthPageProps){return <SellerPage searchParams={props.searchParams}/>;}
export function DashboardPage(){return <SellerPage dashboard/>;}
