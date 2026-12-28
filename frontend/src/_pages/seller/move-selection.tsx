import type { RefObject } from "react";
import { MAX_CATEGORY_MOVE } from "@/shared/model/category-move";
import { movePageAction } from "./move-selection-model";
import styles from "./move-selection.module.css";

type Props = {
  count: number;
  pageCount: number;
  pageSize: number;
  busy: boolean;
  toolbarRef: RefObject<HTMLDivElement | null>;
  statusRef: RefObject<HTMLParagraphElement | null>;
  changePage: (checked: boolean) => void;
  open: (button: HTMLButtonElement) => void;
  finish: () => void;
};

export function MoveSelection({ count, pageCount, pageSize, busy, toolbarRef, statusRef, changePage, open, finish }: Props) {
  const outsidePage = count - pageCount;
  const remaining = MAX_CATEGORY_MOVE - count;
  const pageAction = movePageAction(pageSize, pageCount, remaining);

  return <>
    <div ref={toolbarRef} className={styles.bar}>
      <p className={styles.status} ref={statusRef} role="status" tabIndex={-1}>
        <strong>Выбрано: {count}</strong>{outsidePage > 0 && <span>Вне страницы: {outsidePage}</span>}
      </p>
      <div className={styles.actions}>
        <button type="button" className={`primary-button ${styles.action}`} disabled={!count || busy}
          aria-haspopup="dialog" onClick={event => open(event.currentTarget)}>Перенести</button>
        <button type="button" className={`secondary-button ${styles.action}`} disabled={busy}
          aria-label="Завершить выбор" onClick={finish}>Завершить</button>
      </div>
    </div>
    {(pageAction || !remaining) && <div className={styles.page}>
      {pageAction && <button type="button" className={`secondary-button ${styles.action}`}
        aria-disabled={pageAction === "manual"} disabled={busy} onClick={() => {
          if (pageAction !== "manual") changePage(pageAction === "select");
        }}>{pageAction === "clear" ? "Снять на странице" : "Отметить страницу"}</button>}
      {(!remaining || pageAction === "manual") && <p className={styles.limit} role="status">{remaining
        ? `Осталось мест: ${remaining}. Отметьте нужные товары по одному.`
        : `Можно перенести до ${MAX_CATEGORY_MOVE} товаров. Снимите отметки, чтобы выбрать другие.`}</p>}
    </div>}
  </>;
}
