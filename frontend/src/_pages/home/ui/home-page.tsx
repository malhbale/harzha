import Link from "next/link";
import { currentShop } from "@/entities/seller";
import { PlatformHeader } from "@/shared/ui/platform-header";
import { Icon } from "@/shared/ui/icon";
import { Collection } from "./collection";
import s from "./home.module.css";

export async function HomePage() {
  const owner = await currentShop();
  return <main className="home-shell">
    <PlatformHeader login={!owner} />
    <section className={s.hero}>
      <div className={s.intro}>
        <p className={s.kicker}>Конструктор витрин</p>
        <h1>Ваш магазин<br />в одной ссылке<span>.</span></h1>
        <p className={s.description}>Соберите каталог, поделитесь ссылкой и&nbsp;принимайте заказы в&nbsp;WhatsApp или&nbsp;Telegram.</p>
        <div className={s.actions}>
          <Link className="primary-button" href={owner ? "/dashboard" : "/register"}>
            {owner ? "Мой магазин" : "Создать магазин"} <Icon name="right" size={19} />
          </Link>
          <Link className="secondary-button" href="/demo">Открыть демо-витрину</Link>
        </div>
      </div>
      <Collection />
    </section>
    <section className={s.steps} aria-label="Как работает Harzha">
      <div>
        <Icon name="products" size={24} />
        <h2>Добавьте товары</h2>
        <p>Для книги достаточно фото, названия, категории и цены. Для кофе можно добавить вес и помол.</p>
      </div>
      <div>
        <Icon name="design" size={24} />
        <h2>Оформите витрину</h2>
        <p>Выберите цвета и добавьте логотип. Посмотрите, как магазин выглядит на телефоне, и опубликуйте его.</p>
      </div>
      <div>
        <Icon name="bag" size={24} />
        <h2>Получайте заказы</h2>
        <p>Покупатель без регистрации соберёт корзину и отправит вам список товаров с ценами в мессенджере.</p>
      </div>
    </section>
  </main>;
}
