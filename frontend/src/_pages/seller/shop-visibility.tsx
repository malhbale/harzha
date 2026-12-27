import type { ReactNode } from "react";
import type { ShopSettings } from "@/shared/model/appearance";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import type { publicationBlocker } from "./publication";
import type { Section } from "./dashboard";
import styles from "./overview.module.css";

type Props = {
  published: boolean;
  path: string;
  activeCount: number;
  draftCount: number;
  total: number;
  settings: ShopSettings;
  blocker: ReturnType<typeof publicationBlocker>;
  show: (section: Section) => void;
  busy: boolean;
  error?: string;
  copyLink: () => void;
  copyResult: ReactNode;
  publish: () => void;
};

export function ShopVisibility(props: Props) {
  const { published, activeCount, total, draftCount, path, settings, show, publish, busy, error, copyResult, copyLink } = props;
  const { blocker } = props;
  const contacts = [settings.whatsappPhone && "WhatsApp", settings.telegramUsername && "Telegram"].filter(Boolean);
  return <>
    <div className={styles.visibility}>
      <strong className={styles.status} data-live={published}>{published ? "Витрина открыта" : "Витрина скрыта"}</strong>
      <div className={styles.share}>
        <span>{path}</span>
        <button type="button" className="icon-button" title="Скопировать адрес" aria-label="Скопировать адрес"
          onClick={copyLink}><Icon name="copy" size={18} /></button>
      </div>
      {copyResult}
      {!published && <p>Покупатели смогут открыть ссылку после публикации.</p>}
      <dl>
        <div><dt>{published ? "На витрине" : "Готовы к публикации"}</dt><dd>{activeCount}</dd></div>
        <div><dt>Черновики</dt><dd>{draftCount}</dd></div>
        <div><dt>В архиве</dt><dd>{total - activeCount - draftCount}</dd></div>
      </dl>
      {published && <a className="primary-button" href={path} target="_blank" rel="noopener">
        Открыть витрину <Icon name="external" size={17} />
      </a>}
    </div>
    {blocker ? <p>{blocker.message}</p> : published ?
      <p>Если скрыть магазин, покупатели перестанут видеть витрину и её товары. Данные и фотографии сохранятся.</p> :
      contacts.length ? <p>Заказы через {contacts.join(" и ")}. Черновики и архив останутся скрытыми.</p> : <>
        <p>Без контактов покупатель сможет только скопировать заказ.</p>
        <button type="button" onClick={() => show("settings")}><Icon name="phone" size={18} />Добавить контакты</button>
      </>}
    <Feedback error={error} />
    {blocker ?
      <button type="button" className={styles.confirm} onClick={() => show(blocker.section)}>{blocker.action}</button> :
      <button type="button" className={published ? styles.hide : styles.confirm} aria-disabled={busy} aria-busy={busy}
        onClick={publish}>{busy ? "Сохраняем…" : published ? "Скрыть витрину" : "Опубликовать витрину"}</button>}
  </>;
}
