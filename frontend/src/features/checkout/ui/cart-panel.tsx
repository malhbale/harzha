"use client";

import { useState, type ComponentProps } from "react";
import { Button } from "glisse";
import { MAX_QUANTITY, type CartItem } from "@/entities/cart";
import { ProductPhoto, type Product } from "@/entities/product";
import type { Shop } from "@/entities/shop";
import { createMessengerLink } from "../model/messenger";
import { formatCompactRubles, formatRubles } from "@/shared/lib/money";
import { prepareDraft } from "../model/draft";
import styles from "./cart-panel.module.css";

interface Props {
  items: CartItem[];
  products: Product[];
  shop: Shop;
  onChange: (variantId: string, quantity: number) => void;
  demo?: boolean;
}

interface CartButtonProps extends ComponentProps<"button"> {
  demo?: boolean;
  variant?: "filled" | "glass";
  destructive?: boolean;
}

function CartButton({ demo, variant, destructive, ...props }: CartButtonProps) {
  if (demo) return <Button variant={variant} destructive={destructive} {...props} />;
  const className = variant === "filled" ? "primary-button" : variant === "glass" ? "secondary-button" : undefined;
  return <button type="button" className={className} {...props} />;
}

export function CartPanel({ items, products, shop, onChange, demo }: Props) {
  const [copied, setCopied] = useState(false);
  const [showDraft, setShowDraft] = useState(false);
  const draft = prepareDraft(items, products);
  const price = demo ? formatCompactRubles : formatRubles;
  const whatsapp = shop.whatsappPhone && createMessengerLink("whatsapp", shop.whatsappPhone, draft.message);
  const telegram = shop.telegramUsername && createMessengerLink("telegram", shop.telegramUsername, draft.message);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft.message);
      setCopied(true);
    } catch {
      setShowDraft(true);
      setCopied(false);
    }
  };

  const changeQuantity = (id: string, quantity: number) => {
    onChange(id, quantity);
    setCopied(false);
  };

  if (!items.length) return <p className={demo ? styles.empty : "empty"}>Корзина пока пуста.</p>;

  return (
    <div className={demo ? styles.cart : "cart-panel"}>
      {draft.lines.map((line) => (
        <div className={demo ? styles.line : "cart-line"} key={line.variantId}>
          {demo && <ProductPhoto product={line.product} className={styles.photo} decorative />}
          <div>
            <strong>{line.title}</strong>
            <p>{line.color} / {line.size}</p>
            <p>{price(line.subtotalKopecks)}</p>
          </div>
          <div className={demo ? styles.quantity : "quantity"} role="group" aria-label={`Количество: ${line.title}, ${line.color}, ${line.size}`}>
            <CartButton demo={demo} onClick={() => changeQuantity(line.variantId, line.quantity - 1)} aria-label="Уменьшить количество">−</CartButton>
            <span aria-live="polite">{line.quantity}</span>
            <CartButton demo={demo} disabled={line.quantity >= MAX_QUANTITY} onClick={() => changeQuantity(line.variantId, line.quantity + 1)} aria-label="Увеличить количество">+</CartButton>
          </div>
        </div>
      ))}
      {draft.unavailable.map((id) => (
        <div className="cart-line" key={id}>
          <p>Товар больше не доступен</p>
          <CartButton demo={demo} destructive onClick={() => changeQuantity(id, 0)}>Удалить</CartButton>
        </div>
      ))}
      <div className="cart-total"><span>Итого</span><strong>{price(draft.totalKopecks)}</strong></div>
      <CartButton demo={demo} variant="filled" disabled={!draft.canPrepare} onClick={() => { setShowDraft(true); setCopied(false); }}>
        Подготовить заказ
      </CartButton>
      {showDraft && draft.canPrepare && (
        <section className="draft-panel">
          {!shop.whatsappPhone && !shop.telegramUsername && <p>Демонстрационный магазин. Отправка станет доступна после настройки контактов продавца.</p>}
          {whatsapp && <a className="primary-button" href={whatsapp}>Открыть WhatsApp</a>}
          {telegram && <a className="primary-button" href={telegram}>Открыть Telegram</a>}
          {(shop.whatsappPhone && !whatsapp) || (shop.telegramUsername && !telegram) ? <p>Для этого контакта не удалось подготовить ссылку. Скопируйте текст заказа.</p> : null}
          <textarea aria-label="Текст заказа" autoFocus={demo} readOnly value={draft.message} rows={8} />
          <CartButton demo={demo} variant="glass" onClick={copy}>
            {copied ? "Скопировано" : "Скопировать заказ"}
          </CartButton>
        </section>
      )}
    </div>
  );
}
