import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import type { ShopSettings } from "@/shared/model/appearance";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { AppearanceConflict, useChangedFields, type AppearanceSaveProps } from "./appearance-feedback";
import type { Send } from "./dashboard";
import styles from "./dashboard.module.css";

type Props = AppearanceSaveProps & {
  saved: ShopSettings;
  busy: boolean;
  saving: boolean;
  error?: string;
  send: Send;
  setDirty: (changed: boolean) => void;
  clearError: () => void;
};

function revealField(event: FocusEvent<HTMLFormElement>) {
  const field = event.target;
  if (!(field instanceof HTMLElement)) return;
  requestAnimationFrame(() => {
    if (document.activeElement !== field) return;
    const viewport = window.visualViewport;
    const style = getComputedStyle(field);
    const top = (viewport?.offsetTop ?? 0) + (parseFloat(style.scrollMarginBlockStart) || 0);
    const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight)
      - (parseFloat(style.scrollMarginBlockEnd) || 0);
    const bounds = field.getBoundingClientRect();
    if (bounds.height > bottom - top) return;
    if (bounds.bottom > bottom) window.scrollBy({ top: bounds.bottom - bottom, behavior: "instant" });
    else if (bounds.top < top) window.scrollBy({ top: bounds.top - top, behavior: "instant" });
  });
}

export function Settings({
  active, saved, published, hasConflict, onResolve, afterSave, busy, saving, error, send, clearError, setDirty,
}: Props) {
  const { draft, update: updateDraft, reset: resetDraft } = useChangedFields(saved);
  const [result, setResult] = useState<"saved" | "cancelled" | "review">();
  const values = { ...saved, ...draft };
  const changed = Object.keys(draft).length > 0;
  const firstField = useRef<HTMLInputElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { setDirty(changed); }, [changed, setDirty]);
  useEffect(() => {
    const action = saveButton.current;
    if (busy || !error || hasConflict || !action || document.activeElement !== action) return;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === action) action.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [busy, error, hasConflict]);

  function update(key: keyof ShopSettings, value: string) {
    updateDraft({ [key]: value });
    clearError();
    setResult(previous => previous === "review" ? previous : undefined);
  }

  function cancel() {
    resetDraft();
    clearError();
    setResult("cancelled");
    firstField.current?.focus();
  }

  function resolve(choice: "discard" | "keep") {
    if (choice === "discard") resetDraft();
    setResult(choice === "keep" ? "review" : undefined);
    clearError();
    onResolve(choice);
    firstField.current?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || hasConflict || !changed) return;
    const form = new FormData(event.currentTarget);
    saveButton.current?.focus();
    if (await send("settings", form)) {
      resetDraft();
      setResult("saved");
    }
  }

  return <form className={styles.management} onSubmit={save} onFocus={revealField}>
    <fieldset className={styles.panel} disabled={busy} aria-labelledby="shop-contacts">
      <div className={styles.panelHeading}>
        <h2 id="shop-contacts">Контакты для заказов</h2>
        <p className={styles.muted}>Покупатель сможет открыть чат для заказа в любом указанном мессенджере.</p>
      </div>
      <div className={styles.contactFields}>
        <div className={styles.field}>
          <label htmlFor="shop-whatsapp">Номер WhatsApp</label>
          <input ref={firstField} id="shop-whatsapp" name="whatsappPhone" type="tel" className="control" value={values.whatsappPhone}
            placeholder="+7 900 000-00-00" aria-describedby="whatsapp-help" onChange={event => update("whatsappPhone", event.target.value)} />
          <span id="whatsapp-help" className={styles.muted}>Номер с кодом страны.</span>
        </div>
        <div className={styles.field}>
          <label htmlFor="shop-telegram">Имя пользователя Telegram</label>
          <input id="shop-telegram" name="telegramUsername" className="control" value={values.telegramUsername}
            placeholder="@mila_store" autoCapitalize="none" spellCheck={false} aria-describedby="telegram-help"
            onChange={event => update("telegramUsername", event.target.value)} />
          <span id="telegram-help" className={styles.muted}>Имя из профиля Telegram.</span>
        </div>
      </div>
    </fieldset>
    <fieldset className={styles.panel} disabled={busy} aria-labelledby="shop-information">
      <h2 id="shop-information">О магазине</h2>
      <div className={styles.field}>
        <label htmlFor="shop-description">Описание магазина</label>
        <textarea id="shop-description" name="description" className="control" rows={3} maxLength={300} value={values.description} aria-describedby="shop-description-help"
          onChange={event => update("description", event.target.value)} />
        <span id="shop-description-help" className={styles.muted}>На витрине над каталогом. До 300 символов.</span>
      </div>
      <div className={styles.field}>
        <label htmlFor="shop-delivery">Доставка и оплата</label>
        <textarea id="shop-delivery" name="deliveryInfo" className="control" rows={4} maxLength={1000} value={values.deliveryInfo} aria-describedby="shop-delivery-help"
          onChange={event => update("deliveryInfo", event.target.value)} />
        <span id="shop-delivery-help" className={styles.muted}>Способы, стоимость и сроки доставки. До 1000 символов.</span>
      </div>
    </fieldset>
    {hasConflict ? <AppearanceConflict heading="Настройки изменились в другой вкладке." active={active} busy={busy}
      discard={() => resolve("discard")} keep={() => resolve("keep")} />
    : <div className={styles.formFooter}>
      <Feedback error={error} success={result === "saved" ? (published ? "Настройки сохранены и обновлены на витрине." : "Настройки сохранены.")
        : result === "cancelled" ? "Изменения отменены." : undefined} />
      {result === "review" && <p className={styles.muted} role="status">{changed
        ? "Проверьте значения. Сохранение применит ваши правки поверх новой версии."
        : "Ваши правки совпадают с сохранёнными настройками."}</p>}
      <div className={styles.actions}>
        {result === "saved" && !published && afterSave ? <button type="button" className="primary-button" disabled={busy} onClick={afterSave}>
          К публикации <Icon name="right" size={18} />
        </button> : <button ref={saveButton} type="submit" className="primary-button" aria-disabled={busy || !changed} aria-busy={saving}>
          {saving ? "Сохраняем…" : "Сохранить настройки"}
        </button>}
        {changed && <button type="button" className="secondary-button" disabled={busy} onClick={cancel}>Отменить изменения</button>}
      </div>
    </div>}
  </form>;
}
