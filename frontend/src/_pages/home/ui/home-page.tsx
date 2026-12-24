import Link from "next/link";

import { currentShop } from "@/entities/seller";

export async function HomePage() {
  const name=await currentShop();
  return (
    <main className="home-shell">
      <header className="home-header"><span className="harzha-logo">harzha.</span><Link href={name?"/dashboard":"/login"}>{name?"Мой магазин":"Войти"}</Link></header>
      <section className="home-content">
        <p className="eyebrow">Интернет-витрины</p>
        <h1>Твой магазин<br />в одной ссылке.</h1>
        <p>Каталог, корзина и заказы в WhatsApp или Telegram.</p>
        <Link className="primary-button" href={name?"/dashboard":"/register"}>{name?"Мой магазин":"Создать магазин"}</Link>{" "}
        <Link className="secondary-button" href="/demo">Открыть демо-витрину</Link>
      </section>
    </main>
  );
}
