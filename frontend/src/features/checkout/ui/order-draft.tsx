import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/shared/ui/icon";
import type { PreparedOrder } from "../model/use-prepare-order";
import styles from "./cart-panel.module.css";

export function OrderDraft({ order, demo }: { order: PreparedOrder; demo: boolean }) {
  const { draft, links } = order;
  const [copyStatus, setCopyStatus] = useState<"copied" | "manual" | null>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const whatsapp = links.whatsapp ?? links.whatsappChat;
  const telegram = links.telegram ?? links.telegramChat;
  const needsPaste = (whatsapp && !links.whatsapp) || (telegram && !links.telegram);

  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus();
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.message);
      setCopyStatus("copied");
      return;
    } catch { /* Older browsers or denied clipboard access. */ }

    const field = text.current;
    if (!field) return;
    const trigger = document.activeElement;
    field.focus();
    field.select();
    try {
      if (document.execCommand?.("copy")) {
        if (trigger instanceof HTMLElement) trigger.focus();
        setCopyStatus("copied");
        return;
      }
    } catch { /* Leave the message selected for manual copying. */ }
    setCopyStatus("manual");
  }

  return (
    <section className={styles.order} aria-labelledby={titleId}>
      <h3 id={titleId} ref={heading} tabIndex={-1}>{demo ? "Пример заказа" : "Заказ подготовлен"}</h3>
      {!demo && <p>
        {needsPaste ? "Скопируйте текст и вставьте его в чат продавца, если поле сообщения пустое." : whatsapp || telegram
          ? "Проверьте текст и отправьте заказ продавцу в чате."
          : "Скопируйте текст и отправьте его продавцу."}
      </p>}
      <textarea className="control" ref={text} aria-label="Текст заказа" readOnly value={draft.message} rows={6} />
      <button type="button" className={`secondary-button ${styles.copy}`} onClick={copy}>
        <Icon name={copyStatus === "copied" ? "check" : "copy"} size={18} /> Скопировать заказ
      </button>
      <p className={styles.copyStatus} role="status">
        {copyStatus === "copied" ? "Скопировано в буфер обмена" : copyStatus === "manual" ? "Текст выделен. Скопируйте его с помощью клавиатуры или меню выделения." : ""}
      </p>
      {(whatsapp || telegram) && (
        <div className={styles.messengers}>
          {whatsapp && <a className="primary-button" href={whatsapp} target="_blank" rel="noopener noreferrer">
            Открыть WhatsApp <Icon name="arrow" size={18} />
          </a>}
          {telegram && <a className="primary-button" href={telegram} target="_blank" rel="noopener noreferrer">
            Открыть Telegram <Icon name="arrow" size={18} />
          </a>}
        </div>
      )}
    </section>
  );
}
