import Link from "next/link";
import { currentShop } from "@/entities/seller";
import { PlatformHeader } from "@/shared/ui/platform-header";
import { Icon } from "@/shared/ui/icon";
import { Collection } from "./collection";
import s from "./home.module.css";

export async function HomePage() {
  const name = await currentShop();
  return <main className="home-shell">
    <PlatformHeader login={!name} />
    <section className={s.hero}>
      <div>
        <p className={s.kicker}>Витрины для магазинов одежды</p>
        <h1>Ваш магазин<br /><em>в одной ссылке</em></h1>
        <p className={s.intro}>Соберите каталог, поделитесь ссылкой и&nbsp;принимайте заказы в&nbsp;WhatsApp или Telegram.</p>
        <div className={s.actions}>
          <Link className="primary-button" href={name ? "/dashboard" : "/register"}>
            {name ? "Мой магазин" : "Создать магазин"} <Icon name="right" />
          </Link>
          <Link className="secondary-button" href="/demo">Открыть демо-витрину</Link>
        </div>
      </div>
      <Collection />
    </section>
  </main>;
}
