import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { isReservedCategory } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import { moveCategory, previewCategoryTabs, reconcileCategoryOrder, sameCategoryOrder } from "./category-order-model";
import { CatalogDialog } from "./product-detail";
import type { CategoryRef } from "./product-form";
import styles from "./category-order.module.css";

type Props = {
  categories: CategoryRef[];
  visible: ReadonlyMap<string, number>;
  counts: ReadonlyMap<string, number>;
  published: boolean;
  savedIds: string[];
  revision: string;
  busy: boolean;
  saving: boolean;
  error?: string;
  clearError: () => void;
  close: () => void;
  setDirty: (dirty: boolean) => void;
  save: (ids: string[], revision: string) => Promise<void>;
};

function showFocus(element: HTMLElement | null, block: ScrollLogicalPosition = "nearest") {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block, inline: "nearest", behavior: "instant" });
}

export function CategoryOrder({ categories, visible, counts, published, savedIds, revision, busy, saving, error, clearError, close, setDirty, save }: Props) {
  const names = new Map(categories.map(category => [category.id, category.name]));
  const [base, setBase] = useState(() => ({ ids: savedIds, revision, names }));
  const [ids, setIds] = useState(savedIds);
  const [discard, setDiscard] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [review, setReview] = useState("");
  const previewId = useId();
  const moveFocus = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const conflictHeading = useRef<HTMLHeadingElement>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const dirty = !sameCategoryOrder(ids, base.ids);
  const conflict = revision !== base.revision;
  const tabs = previewCategoryTabs(ids, names, visible);
  const hasReservedCategory = categories.some(category => isReservedCategory(category.name));
  const countLabel = published ? "Товары на витрине" : "Товары для витрины";

  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);

  useLayoutEffect(() => {
    if (moveFocus.current) {
      showFocus(moveFocus.current);
      moveFocus.current = null;
    }
  }, [ids]);

  useLayoutEffect(() => {
    if (discard) showFocus(continueButton.current);
    else if (previousFocus.current) {
      showFocus(previousFocus.current.isConnected ? previousFocus.current : conflictHeading.current ?? previewHeading.current);
      previousFocus.current = null;
    }
  }, [discard]);

  useEffect(() => {
    if (conflict) showFocus(conflictHeading.current);
    else if (error) showFocus(errorNotice.current, "center");
  }, [conflict, error]);

  function requestClose() {
    if (busy) return;
    if (discard) {
      setDiscard(false);
      return;
    }
    if (!dirty) {
      close();
      return;
    }
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDiscard(true);
  }

  function move(id: string, position: number, button: HTMLButtonElement) {
    if (conflict || busy) return;
    const next = moveCategory(ids, id, position);
    if (next === ids) return;
    clearError();
    moveFocus.current = button;
    setIds(next);
    setReview("");
    setAnnouncement(`«${names.get(id)}» теперь на месте ${position + 1} из ${ids.length}.`);
  }

  function resolveConflict(keepDraft: boolean) {
    if (busy) return;
    const next = keepDraft ? reconcileCategoryOrder(ids, savedIds) : savedIds;
    setBase({ ids: savedIds, revision, names });
    setIds(next);
    setAnnouncement("");
    clearError();
    setReview(!keepDraft ? "Загружен сохранённый порядок." : sameCategoryOrder(next, savedIds)
      ? "После переноса порядок совпадает с сохранённым."
      : "Черновик перенесён. Сверьте вкладки и сохраните порядок.");
    showFocus(previewHeading.current);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || conflict || !dirty || discard) return;
    void save(ids, base.revision);
  }

  return <CatalogDialog title="Порядок на витрине" className={styles.editor} close={requestClose}>
    {discard && <div className={styles.confirm}>
      <h3>Отменить изменения порядка?</h3>
      <p className={styles.muted}>Несохранённые перестановки будут потеряны.</p>
      <div className={styles.actions}>
        <button ref={continueButton} type="button" className="primary-button" onClick={() => setDiscard(false)}>
          Продолжить редактирование
        </button>
        <button type="button" className={`secondary-button ${styles.discard}`} onClick={close}>Отменить изменения</button>
      </div>
    </div>}
    <form className={styles.form} hidden={discard} onSubmit={submit}>
      <div className={styles.content}>
        {conflict && <div className={styles.conflict}>
          <h3 ref={conflictHeading} tabIndex={-1}>Категории или их порядок изменились</h3>
          <p>Ваш черновик сохранён в редакторе. Можно загрузить сохранённый порядок{dirty
            ? " или перенести порядок оставшихся категорий. Новые категории появятся в конце списка."
            : "."}</p>
          <div className={styles.actions}>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => resolveConflict(false)}>
              Загрузить сохранённый порядок
            </button>
            {dirty && <button type="button" className="secondary-button" disabled={busy} onClick={() => resolveConflict(true)}>
              Перенести мой порядок
            </button>}
          </div>
        </div>}
        {review && !conflict && <p className={styles.review} role="status">{review}</p>}
        <section className={styles.preview} aria-labelledby={previewId}>
          <h3 id={previewId} ref={previewHeading} tabIndex={-1}>{conflict ? "Вкладки по черновику" : "Вкладки у покупателя"}</h3>
          {tabs.length ? <ol className={styles.tabs} role="list" aria-label="Последовательность вкладок">
            <li className={styles.allTab}>Все</li>
            {tabs.map(id => <li key={id}>{names.get(id)}</li>)}
          </ol> : <p className={styles.muted}>
            Вкладки появятся, когда товары для витрины будут хотя бы в двух категориях.
          </p>}
          {hasReservedCategory && <p className={styles.muted}>
            Товары из категории с названием «Все» остаются в общей выдаче. Переименуйте категорию для отдельной вкладки.
          </p>}
        </section>
        <section aria-label="Порядок всех категорий" className={styles.categories}>
          <p className={styles.muted}>{countLabel}. Пустые категории можно переставить.</p>
          {ids.length ? <ol className={styles.list}>
            {ids.map((id, index) => {
              const name = names.get(id) ?? base.names.get(id);
              const status = !names.has(id) ? "Удалена" : name && !counts.has(name) ? "Пустая" : undefined;
              const count = name ? visible.get(name) ?? 0 : 0;
              return <li key={id}>
                <div className={styles.row}>
                  <div className={styles.categoryName}>
                    <strong>{name}</strong>{" "}
                    {status ? <span className={styles.muted}>{status}</span> : <span className={styles.count}>
                      <span className={styles.visuallyHidden}>{countLabel} </span>{count}
                    </span>}
                  </div>
                  {!conflict && <div className={styles.moveActions}>
                    <button className={`icon-button ${styles.moveButton}`} type="button" disabled={busy}
                      aria-disabled={index === 0} title="Поднять выше" aria-label={`Поднять «${name}» выше`}
                      onClick={event => move(id, index - 1, event.currentTarget)}>
                      <span className={styles.up}><Icon name="down" size={18} /></span>
                    </button>
                    <button className={`icon-button ${styles.moveButton}`} type="button" disabled={busy}
                      aria-disabled={index === ids.length - 1} title="Опустить ниже" aria-label={`Опустить «${name}» ниже`}
                      onClick={event => move(id, index + 1, event.currentTarget)}>
                      <Icon name="down" size={18} />
                    </button>
                    {ids.length > 2 && <button className={`secondary-button ${styles.moveButton} ${styles.first}`} type="button"
                      disabled={busy} aria-disabled={index === 0} title="Переместить в начало" aria-label={`Переместить «${name}» в начало`}
                      onClick={event => move(id, 0, event.currentTarget)}>
                      <span className={styles.firstIcon}><Icon name="right" size={18} /></span>
                      <span className={styles.firstLabel}>В начало</span>
                    </button>}
                  </div>}
                </div>
              </li>;
            })}
          </ol> : <p className={styles.muted}>Категорий пока нет.</p>}
        </section>
        <p className={styles.visuallyHidden} role="status">{announcement}</p>
        {error && !conflict && <p className="feedback" role="alert" ref={errorNotice} tabIndex={-1}>{error}</p>}
      </div>
      <div className={styles.footer}>
        <div className={styles.actions}>
          <button type="submit" className="primary-button" aria-disabled={busy || conflict || !dirty} aria-busy={saving}>
            {saving ? "Сохраняем…" : "Сохранить порядок"}
          </button>
          <button type="button" className="secondary-button" disabled={busy} onClick={requestClose}>Отмена</button>
        </div>
      </div>
    </form>
  </CatalogDialog>;
}
