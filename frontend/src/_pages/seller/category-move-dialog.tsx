import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { Listing } from "@/entities/seller";
import type { CategoryMove, CategoryMoveResult } from "@/shared/model/category-move";
import { isReservedCategory, productPriceLabel } from "@/shared/model/product";
import { Icon } from "@/shared/ui/icon";
import { CatalogDialog } from "./product-detail";
import type { CategoryRef } from "./product-form";
import { changedFields, inspectCategoryMove, productCount, type MoveDraft } from "./category-move-draft";
import s from "./category-move-dialog.module.css";

type Props = {
  selected: Listing[];
  items: Listing[];
  categories: CategoryRef[];
  orderRevision: string;
  busy: boolean;
  error?: string;
  clearError: () => void;
  close: () => void;
  review: (next: Listing[]) => void;
  move: (input: CategoryMove) => Promise<CategoryMoveResult | undefined>;
  done: (result: CategoryMoveResult) => void;
};

function itemInfo(item: Listing) {
  const state = item.archived ? "Архив" : item.draft ? "Черновик" : null;
  return [item.sku, item.category, productPriceLabel(item), state].filter(Boolean).join(" · ");
}

function focus(element: HTMLElement | null) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: "nearest", behavior: "instant" });
}

export function CategoryMoveDialog({ selected, items, categories, orderRevision, busy, error, clearError,
  close, review, move, done }: Props) {
  const destinations = categories.filter(category => !isReservedCategory(category.name));
  const [draft, setDraft] = useState<MoveDraft>(() => ({
    create: !destinations.some(category => selected.some(item => item.category !== category.name)),
    name: "", orderRevision,
  }));
  const [query, setQuery] = useState("");
  const [discard, setDiscard] = useState<"close" | "removed">();
  const [reviewed, setReviewed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const resume = useRef<HTMLButtonElement>(null);
  const beforeDiscard = useRef<HTMLElement>(null);
  const hint = useId();
  const result = inspectCategoryMove(selected, items, categories, orderRevision, draft);
  const visible = destinations.filter(entry => entry.name.toLowerCase().includes(query.trim().toLowerCase()));
  const from = new Set(selected.map(item => item.category));
  const changeMode = (create: boolean, target?: CategoryRef) => {
    clearError();
    setReviewed(false);
    setQuery("");
    setDraft(previous => ({ ...previous, create, target, orderRevision }));
    if (create) requestAnimationFrame(() => focus(input.current));
  };

  useLayoutEffect(() => {
    if (discard) focus(resume.current);
    else if (beforeDiscard.current) {
      focus(beforeDiscard.current.isConnected ? beforeDiscard.current : input.current);
      beforeDiscard.current = null;
    } else if (result.conflict) focus(reviewTitle.current);
    else if (error || reviewed) focus(notice.current);
  }, [discard, error, result.conflict, reviewed]);

  function confirmDiscard(reason: "close" | "removed") {
    beforeDiscard.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDiscard(reason);
  }

  function requestClose() {
    if (busy) return;
    if (discard) { setDiscard(undefined); return; }
    if (draft.name.trim()) confirmDiscard("close");
    else close();
  }

  function acknowledge() {
    if (result.alreadyThere) {
      done({ movedTo: result.alreadyThere, movedCount: 0 });
      return;
    }
    if (!result.retained.length && draft.name.trim()) {
      confirmDiscard("removed");
      return;
    }
    clearError();
    setDraft(previous => ({ ...previous, orderRevision, target: result.targetChanged ? undefined : previous.target }));
    setReviewed(true);
    review(result.retained);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || discard || !result.payload) return;
    setReviewed(false);
    const success = await move(result.payload);
    if (success) done(success);
  }

  return <CatalogDialog title="Перенос товаров" close={requestClose} className={s.dialog}>
    {discard && <div className={s.confirm}>
      <h3>Отменить ввод названия?</h3>
      <p className={s.muted}>{discard === "removed"
        ? "Все отмеченные товары удалены. Скопируйте название, если хотите использовать его позже."
        : "Введённое название исчезнет. Отметки товаров сохранятся."}</p>
      <input className="control" aria-label="Введённое название" readOnly value={draft.name} onFocus={event => event.target.select()} />
      <div className={s.actions}>
        <button ref={resume} className="primary-button" type="button" onClick={() => setDiscard(undefined)}>
          {discard === "removed" || result.conflict ? "Вернуться" : "Продолжить ввод"}
        </button>
        <button className="secondary-button" type="button" onClick={() => discard === "removed" ? review([]) : close()}>
          Отменить перенос
        </button>
      </div>
    </div>}
    <form hidden={!!discard} className={s.form} onSubmit={submit}>
      <div className={s.content}>
        {result.conflict && <section className={s.review}>
          <h3 tabIndex={-1} ref={reviewTitle}>Проверьте изменения</h3>
          <p>{result.alreadyThere
            ? `Все выбранные товары уже в категории «${result.alreadyThere.name}». Повторять перенос не нужно.`
            : "Каталог изменился. Перед переносом сверьте выбор."}</p>
          {result.changes.length > 0 && <ul className={s.list}>
            {result.changes.map(({ before, after }) => <li key={before.id}>
              <strong>{before.title}</strong>
              {after ? <>
                <span>Обновлено — {changedFields(before, after)}.</span>
                {itemInfo(before) !== itemInfo(after) && <span>Было — {itemInfo(before)}</span>}
                <span>Сейчас — {after.title !== before.title && after.title + " · "}{itemInfo(after)}</span>
              </> : <span>Товар удалён и будет исключён из выбора.</span>}
            </li>)}
          </ul>}
          {result.targetChanged && <p>Назначение «{draft.target?.name}» изменилось. Выберите категорию заново.</p>}
          {result.orderChanged && !result.alreadyThere && <p>Изменились категории или их порядок. Введённое название осталось в форме.</p>}
          <button type="button" className="secondary-button" disabled={busy} onClick={acknowledge}>
            {result.alreadyThere ? "Показать товары в категории" :
              result.retained.length ? "Принять обновления" : "Снять выбор удалённых товаров"}
          </button>
        </section>}
        {reviewed && !result.conflict && <p role="status" tabIndex={-1} ref={notice} className={s.muted}>
          Список обновлён. Проверьте назначение и подтвердите перенос.
        </p>}
        <details className={s.summary}>
          <summary>
            <span>Выбрано — {productCount(selected.length)}
              {from.size === 1 && <small>Из категории «{selected[0]?.category}»</small>}
            </span>
            <Icon name="down" size={18} />
          </summary>
          <ul className={s.list}>
            {selected.map(item => <li key={item.id}><strong>{item.title}</strong><span>{itemInfo(item)}</span></li>)}
          </ul>
        </details>
        <fieldset className={s.target} disabled={busy || result.conflict}>
          <legend>Куда перенести</legend>
          <div className={s.modes}>
            <button type="button" aria-pressed={!draft.create} onClick={() => changeMode(false)}>Из списка</button>
            <button type="button" aria-pressed={draft.create} onClick={() => changeMode(true)}>
              <Icon name="plus" size={16} /> Новая
            </button>
          </div>
          {draft.create ? <>
            <label className={s.field}>Название новой категории
              <input ref={input} className="control" required maxLength={48} value={draft.name} placeholder="Например, подарки"
                aria-describedby={hint} aria-invalid={!!result.problem}
                onChange={event => {
                  clearError();
                  setReviewed(false);
                  setDraft({ ...draft, name: event.target.value });
                }} />
            </label>
            <p id={hint} className={result.problem ? s.error : s.muted}>
              {result.problem ?? "Создадим категорию вместе с переносом."}
            </p>
            {result.duplicate && !isReservedCategory(result.duplicate.name) &&
              <button type="button" className="secondary-button" onClick={() => changeMode(false, result.duplicate)}>
                Выбрать «{result.duplicate.name}»
              </button>}
          </> : <>
            {destinations.length > 5 && <label className={`control ${s.search}`}>
              <Icon name="search" size={18} />
              <input type="search" maxLength={48} placeholder="Найти категорию" aria-label="Поиск категории назначения"
                value={query} onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }}
                onChange={event => {
                  clearError();
                  setQuery(event.target.value);
                  setDraft({ ...draft, target: undefined });
                }} />
            </label>}
            {visible.length > 0 ? <div className={s.choices}>
              {visible.map(entry => {
                const current = from.size === 1 && from.has(entry.name);
                return <label key={entry.id} className={s.choice}>
                  <input type="radio" name="destination" value={entry.id} disabled={current}
                    checked={draft.target?.id === entry.id} onChange={() => {
                      clearError();
                      setReviewed(false);
                      setDraft({ ...draft, target: entry });
                    }} />
                  <span>{entry.name}</span>
                  {current && <small>Уже здесь</small>}
                </label>;
              })}
            </div> : <p role="status" className={s.muted}>{query ? "Таких категорий нет." : "Создайте новую категорию."}</p>}
            {result.same > 0 && <p className={s.muted}>Уже в этой категории — {productCount(result.same)}. Оставим на месте.</p>}
          </>}
        </fieldset>
        <p className={s.muted}>Цены, варианты и видимость товаров сохранятся.</p>
        {error && !result.conflict && <p className={s.error} role="alert" tabIndex={-1} ref={notice}>{error}</p>}
      </div>
      <div className={s.actions}>
        <button type="submit" className="primary-button" disabled={!result.payload} aria-disabled={busy} aria-busy={busy}>
          {busy ? "Переносим…" : result.payload ? "Перенести " + productCount(result.count) : "Перенести"}
        </button>
        <button type="button" className="secondary-button" disabled={busy} onClick={requestClose}>Отмена</button>
      </div>
    </form>
  </CatalogDialog>;
}
