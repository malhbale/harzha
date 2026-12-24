"use client";
import { useState } from "react";
import { demoProducts, ProductPhoto } from "@/entities/product";
import { Icon } from "@/shared/ui/icon";
import { formatCompactRubles } from "@/shared/lib/money";
import s from "./home.module.css";

export function Collection() {
  const [index, setIndex] = useState(0);
  const product = demoProducts[index];
  const turn = (step: number) => setIndex(i => (i + step + demoProducts.length) % demoProducts.length);
  return <section className={s.collection} aria-label="Товары демо-витрины" aria-roledescription="Карусель">
    <ProductPhoto key={product.id} className={s.photo} product={product} loading="eager" />
    <div className={s.caption}>
      <div aria-live="polite" aria-atomic="true">
        <h2>{product.title}</h2><p>{formatCompactRubles(product.priceKopecks)}</p>
      </div>
      <button className="icon-button" aria-label="Предыдущий товар" onClick={() => turn(-1)}><Icon name="left" /></button>
      <button className="icon-button" aria-label="Следующий товар" onClick={() => turn(1)}><Icon name="right" /></button>
    </div>
  </section>;
}
