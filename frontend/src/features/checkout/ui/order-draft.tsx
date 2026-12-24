import { useEffect, useId, useRef, useState } from "react";
import { ProductPhoto } from "@/entities/product";
import { formatRubles } from "@/shared/lib/money";
import { Icon } from "@/shared/ui/icon";
import type { PreparedOrder } from "../model/use-prepare-order";
import styles from "./cart-panel.module.css";

export function OrderDraft({ order, demo, onEdit, isCurrent }: {
  order: PreparedOrder;
  demo: boolean;
  onEdit: () => void;
  isCurrent: () => boolean;
}) {
  const { draft, links } = order;
  const [copyStatus, setCopyStatus] = useState<"copied" | "manual" | null>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const expandedText = useRef<HTMLDetailsElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const whatsapp = links.whatsapp ?? links.whatsappChat;
  const telegram = links.telegram ?? links.telegramChat;
  const needsPaste = (whatsapp && !links.whatsapp) || (telegram && !links.telegram);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);

  function preventStaleAction(event: { preventDefault: () => void }) {
    if (!isCurrent()) event.preventDefault();
  }

  async function copy() {
    if (!isCurrent()) return;
    try {
      await navigator.clipboard.writeText(draft.message);
      if (isCurrent()) setCopyStatus("copied");
      return;
    } catch { /* Older browsers or denied clipboard access. */ }

    if (!isCurrent()) return;
    const field = text.current;
    const details = expandedText.current;
    if (!field || !details) return;
    const trigger = document.activeElement;
    const wasOpen = details.open;
    details.open = true;
    field.focus({ preventScroll: true });
    field.select();
    let copied = false;
    try {
      copied = document.execCommand?.("copy") ?? false;
    } catch { /* Leave the message selected for manual copying. */ }
    if (!isCurrent()) return;
    if (copied) {
      details.open = wasOpen;
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
      setCopyStatus("copied");
      return;
    }
    field.scrollIntoView({ block: "nearest", behavior: "instant" });
    setCopyStatus("manual");
  }

  return (
    <section className={styles.order} aria-labelledby={titleId}>
      <h3 id={titleId} ref={heading} tabIndex={-1}>{demo ? "Пример заказа" : "Заказ подготовлен"}</h3>
      <ul className={styles.orderLines} aria-label="Позиции заказа">
        {draft.lines.map(line => <li key={line.variantId}>
          <div className={styles.orderIdentity} data-image={!!line.product.image}>
            {line.product.image && <ProductPhoto product={line.product} className={styles.orderPhoto} sizes="2.75rem" decorative />}
            <div>
              <h4>{line.title}</h4>
              {line.selection && <p>{line.selection}</p>}
            </div>
          </div>
          <p className={styles.lineAmount}><span>{line.quantity} шт. × {formatRubles(line.priceKopecks)}</span><strong>{formatRubles(line.subtotalKopecks)}</strong></p>
        </li>)}
      </ul>
      <p className={styles.total}><span>Итого</span><strong>{formatRubles(draft.totalKopecks)}</strong></p>
      {!demo && <p className={styles.orderInstruction}>
        {needsPaste ? "Скопируйте текст и вставьте его в чат продавца, если поле сообщения пустое." : whatsapp || telegram
          ? "Проверьте позиции и отправьте заказ продавцу в чате."
          : "Скопируйте текст и отправьте его продавцу."}
      </p>}
      {(whatsapp || telegram) && (
        <div className={styles.messengers}>
          {whatsapp && <a className="primary-button" href={whatsapp} target="_blank" rel="noopener noreferrer"
            onClick={preventStaleAction} onAuxClick={preventStaleAction} onContextMenu={preventStaleAction}>
            Открыть WhatsApp <Icon name="external" size={18} />
          </a>}
          {telegram && <a className="primary-button" href={telegram} target="_blank" rel="noopener noreferrer"
            onClick={preventStaleAction} onAuxClick={preventStaleAction} onContextMenu={preventStaleAction}>
            Открыть Telegram <Icon name="external" size={18} />
          </a>}
        </div>
      )}
      <div className={styles.orderActions}>
        <button type="button" className={whatsapp || telegram ? "secondary-button" : "primary-button"} onClick={copy}>
          <Icon name={copyStatus === "copied" ? "check" : "copy"} size={18} /> Скопировать заказ
        </button>
        <button type="button" className={styles.changeToggle} onClick={onEdit}>
          <Icon name="edit" size={18} /> Изменить корзину
        </button>
      </div>
      <p className={styles.copyStatus} role="status">
        {copyStatus === "copied" ? "Скопировано в буфер обмена" : copyStatus === "manual" ? "Текст выделен. Скопируйте его с помощью клавиатуры или меню выделения." : ""}
      </p>
      <details className={styles.orderText} ref={expandedText}>
        <summary>Текст заказа <Icon name="down" size={18} /></summary>
        <div className={styles.messageField}>
          <div aria-hidden="true">{draft.message}{"\n "}</div>
          <textarea className="control" ref={text} aria-label="Текст заказа" readOnly value={draft.message} rows={1}
            onCopy={preventStaleAction} />
        </div>
      </details>
    </section>
  );
}
