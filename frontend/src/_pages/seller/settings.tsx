import { useEffect, useState, type FormEvent } from "react";
import type { ShopSettings } from "@/shared/model/appearance";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import type { Send } from "./dashboard";
import styles from "./dashboard.module.css";

type Props = {
  saved: ShopSettings;
  busy: boolean;
  saving: boolean;
  error?: string;
  send: Send;
  setDirty: (changed: boolean) => void;
  clearError: () => void;
};

export function Settings({ saved, busy, saving, error, send, clearError, setDirty }: Props) {
  const [draft, setDraft] = useState<Partial<ShopSettings>>({});
  const [success, setSuccess] = useState(false);
  const values = { ...saved, ...draft };
  const changed = (Object.keys(draft) as (keyof ShopSettings)[]).some(key => draft[key] !== saved[key]);
  useEffect(() => { setDirty(changed); }, [changed, setDirty]);

  function update(key: keyof ShopSettings, value: string) {
    setDraft(previous => ({ ...previous, [key]: value }));
    clearError();
    setSuccess(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (changed && await send("settings", new FormData(event.currentTarget))) {
      setDraft({});
      setSuccess(true);
    }
  }

  return <form className={styles.management} onSubmit={save}>
    <fieldset className={styles.panel} disabled={busy} aria-labelledby="shop-information">
      <h2 id="shop-information">О магазине</h2>
      <label className={styles.field}>Описание магазина
        <textarea name="description" className="control" rows={3} maxLength={300} value={values.description}
          onChange={event => update("description", event.target.value)} />
        <span className={styles.muted}>До 300 символов. Покупатель увидит описание на витрине.</span>
      </label>
      <label className={styles.field}>Доставка и оплата
        <textarea name="deliveryInfo" className="control" rows={5} maxLength={1000} value={values.deliveryInfo}
          onChange={event => update("deliveryInfo", event.target.value)} />
        <span className={styles.muted}>До 1000 символов. Укажите способы, стоимость и сроки доставки.</span>
      </label>
    </fieldset>
    <fieldset className={styles.panel} disabled={busy} aria-labelledby="shop-contacts">
      <h2 id="shop-contacts">Контакты для заказов</h2>
      <p className={styles.muted}>Укажите один или оба контакта, чтобы покупателю было проще отправить заказ.</p>
      <div className={styles.contactFields}>
        <label className={styles.field}>Номер WhatsApp
          <input name="whatsappPhone" type="tel" className="control" value={values.whatsappPhone}
            placeholder="+7 900 000-00-00" onChange={event => update("whatsappPhone", event.target.value)} />
        </label>
        <label className={styles.field}>Имя пользователя Telegram
          <input name="telegramUsername" className="control" value={values.telegramUsername}
            placeholder="@mila_store" autoCapitalize="none" spellCheck={false}
            onChange={event => update("telegramUsername", event.target.value)} />
        </label>
      </div>
    </fieldset>
    <div className={styles.formFooter}>
      <div className={styles.actions}>
        <button type="submit" className="primary-button" disabled={busy || !changed} aria-busy={saving}>
          {!saving && <Icon name="check" size={18} />}
          {saving ? "Сохраняем…" : "Сохранить настройки"}
        </button>
      </div>
      <Feedback error={error} success={success ? "Настройки сохранены." : undefined} />
    </div>
  </form>;
}
