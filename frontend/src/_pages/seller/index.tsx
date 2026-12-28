import { redirect } from "next/navigation";
import { currentShop, store } from "@/entities/seller";
import { HarzhaLogo } from "@/shared/ui/harzha-logo";
import { logout } from "./actions";
import { Dashboard } from "./dashboard";

export async function DashboardPage() {
  const owner = await currentShop();
  if (!owner) redirect("/login");
  const { catalog } = store();
  // Keep the native sign-out form in the first HTML response. A streamed
  // loading boundary would need JavaScript to reveal it after sign-in.
  return <>
    <noscript>
      <main className="route-state">
        <HarzhaLogo />
        <h1>Вы вошли в магазин @{owner}</h1>
        <p>Чтобы управлять магазином, включите JavaScript в браузере и обновите страницу.</p>
        <a className="primary-button" href="/dashboard">Обновить страницу</a>
        <form action={logout}>
          <button type="submit" className="secondary-button">Выйти из кабинета</button>
        </form>
      </main>
    </noscript>
    <Dashboard key={owner} owner={owner} initial={catalog.editorSnapshot(owner)} />
  </>;
}
