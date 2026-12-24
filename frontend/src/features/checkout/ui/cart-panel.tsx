"use client";

import { useState } from "react";
import type { CartItem } from "@/entities/cart";
import type { Product } from "@/entities/product";
import type { Shop } from "@/entities/shop";
import { createMessengerLink } from "../model/messenger";
import { formatRubles } from "@/shared/lib/money";
import { prepareDraft } from "../model/draft";

interface Props {
  items: CartItem[];
  products: Product[];
  shop: Shop;
  onChange: (variantId: string, quantity: number) => void;
}

export function CartPanel({ items, products, shop, onChange }: Props) {
  const [copied, setCopied] = useState(false);
  const [showDraft, setShowDraft] = useState(false);
  const draft = prepareDraft(items, products);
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

  if (!items.length) return <p className="empty">Корзина пока пуста.</p>;

  return (
    <div className="cart-panel">
      {draft.lines.map((line) => (
        <div className="cart-line" key={line.variantId}>
          <div>
            <strong>{line.title}</strong>
            <p>{line.color} / {line.size}</p>
            <p>{formatRubles(line.subtotalKopecks)}</p>
          </div>
          <div className="quantity">
            <button type="button" onClick={() => { onChange(line.variantId, line.quantity - 1); setCopied(false); }} aria-label="Уменьшить количество">−</button>
            <span>{line.quantity}</span>
            <button type="button" disabled={line.quantity >= 10} onClick={() => { onChange(line.variantId, line.quantity + 1); setCopied(false); }} aria-label="Увеличить количество">+</button>
          </div>
        </div>
      ))}
      {draft.unavailable.map((id) => (
        <div className="cart-line" key={id}><p>Товар больше не доступен</p><button type="button" onClick={() => onChange(id, 0)}>Удалить</button></div>
      ))}
      <div className="cart-total"><span>Итого</span><strong>{formatRubles(draft.totalKopecks)}</strong></div>
      <button type="button" className="primary-button" disabled={!draft.canPrepare} onClick={() => { setShowDraft(true); setCopied(false); }}>
        Подготовить заказ
      </button>
      {showDraft && draft.canPrepare && (
        <section className="draft-panel">
          {!shop.whatsappPhone && !shop.telegramUsername && <p>Демонстрационный магазин. Отправка станет доступна после настройки контактов продавца.</p>}
          {whatsapp && <a className="primary-button" href={whatsapp}>Открыть WhatsApp</a>}
          {telegram && <a className="primary-button" href={telegram}>Открыть Telegram</a>}
          {(shop.whatsappPhone && !whatsapp) || (shop.telegramUsername && !telegram) ? <p>Для этого контакта не удалось подготовить ссылку. Скопируйте текст заказа.</p> : null}
          <textarea aria-label="Текст заказа" readOnly value={draft.message} rows={8} />
          <button type="button" className="secondary-button" onClick={copy}>
            {copied ? "Скопировано" : "Скопировать заказ"}
          </button>
        </section>
      )}
    </div>
  );
}
