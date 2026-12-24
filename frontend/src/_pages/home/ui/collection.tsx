"use client";

import Image from "next/image";
import { useState } from "react";
import { showcaseProducts } from "@/entities/product";
import { Icon } from "@/shared/ui/icon";
import { productPriceLabel } from "@/shared/model/product";
import s from "./home.module.css";

const examples = showcaseProducts.filter(product => product.image);

export function Collection() {
  const [index, setIndex] = useState(0);
  const product = examples[index];
  const turn = (step: number) => setIndex(current => (current + step + examples.length) % examples.length);

  return <section className={s.collection} aria-label="Товары демо-витрины" aria-roledescription="Карусель">
    <div className={s.stage}>
      <div className={s.photo}>
        <Image key={product.id} src={product.image!} fill sizes="(max-width: 760px) 72vw, 430px" loading="eager" alt={product.title} />
      </div>
      <div className={s.previews}>
        {[1, 2, 3].map(step => {
          const preview = examples[(index + step) % examples.length];
          return <button key={step} onClick={() => turn(step)} aria-label={"Показать товар «" + preview.title + "»"}>
            <Image src={preview.image!} alt="" fill sizes="(max-width: 760px) 22vw, 145px" />
          </button>;
        })}
      </div>
    </div>
    <div className={s.caption}>
      <div aria-live="polite" aria-atomic="true">
        <h2>{product.title}</h2>
        <p>{productPriceLabel(product)}</p>
      </div>
      <button className="icon-button" aria-label="Предыдущий товар" onClick={() => turn(-1)}><Icon name="left" /></button>
      <button className="icon-button" aria-label="Следующий товар" onClick={() => turn(1)}><Icon name="right" /></button>
    </div>
  </section>;
}
