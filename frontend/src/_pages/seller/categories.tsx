import { useRef, useState, type FormEvent } from "react";
import type { Listing } from "@/entities/seller";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import type { Send } from "./dashboard";
import styles from "./dashboard.module.css";

type Props = {
  categories: string[];
  items: Listing[];
  send: Send;
  busy: boolean;
  saving: boolean;
  error?: string;
  clearError: () => void;
};

type Edit = { name: string; kind: "rename" | "remove" };

export function Categories({ categories, items, send, busy, saving, error, clearError }: Props) {
  const [edit, setEdit] = useState<Edit>();
  const [target, setTarget] = useState<string>();
  const [success, setSuccess] = useState<{ target?: string; message: string }>();
  const createInput = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);

  function clearMessages() {
    clearError();
    setSuccess(undefined);
  }

  function cancel() {
    clearMessages();
    setEdit(undefined);
    requestAnimationFrame(() => opener.current?.focus());
  }

  async function change(previous: string, name: string) {
    clearMessages();
    setTarget(previous);
    const form = new FormData();
    form.set("previous", previous);
    form.set("name", name);
    if (!await send("category", form)) return false;
    setSuccess({
      target: previous ? name || undefined : "",
      message: previous ? (name ? "Категория переименована." : "Категория удалена.") : "Категория добавлена.",
    });
    setEdit(undefined);
    return true;
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = createInput.current?.value.trim();
    if (!name || !await change("", name)) return;
    if (createInput.current) createInput.current.value = "";
  }

  return <div className={styles.management}>
    <section className={styles.panel} aria-labelledby="create-category">
      <h2 id="create-category">Новая категория</h2>
      <form className={styles.inlineForm} onSubmit={create}>
        <label className={styles.field}>
          Название категории
          <input ref={createInput} className="control" required maxLength={48} placeholder="Например, рубашки"
            disabled={busy || !!edit} onChange={event => {
              event.currentTarget.setCustomValidity(event.currentTarget.value.trim() ? "" : "Введите название категории.");
              clearMessages();
            }} />
        </label>
        <button type="submit" className="primary-button" disabled={busy || !!edit} aria-busy={saving && target === ""}>
          {saving && target === "" ? "Добавляем…" : <><Icon name="plus" size={18} /> Добавить</>}
        </button>
      </form>
      <Feedback error={target === "" ? error : undefined} success={success?.target === "" ? success.message : undefined} />
    </section>
    <section className={styles.panel} aria-labelledby="category-list">
      <h2 id="category-list">Категории магазина</h2>
      {categories.length ? <ul className={styles.categoryList}>
        {categories.map(name => {
          const count = counts.get(name) ?? 0;
          const editing = edit?.name === name;
          const savingRow = saving && target === name;
          return <li key={name}>
            <div className={styles.categoryRow}>
              <div>
                <h3>{name}</h3>
                <p className={styles.muted}>Товаров: {count}</p>
              </div>
              <div className={styles.actions}>
                <button type="button" className="option" disabled={busy} aria-expanded={editing && edit.kind === "rename"}
                  aria-label={`Переименовать категорию «${name}»`} onClick={event => {
                    opener.current = event.currentTarget;
                    clearMessages();
                    setEdit({ name, kind: "rename" });
                  }}>Переименовать</button>
                <button type="button" className={`icon-button ${styles.danger}`} disabled={busy || count > 0}
                  aria-expanded={editing && edit.kind === "remove"}
                  aria-label={`Удалить категорию «${name}»`}
                  title={count ? "В категории есть товары" : "Удалить категорию"} onClick={event => {
                    opener.current = event.currentTarget;
                    clearMessages();
                    setEdit({ name, kind: "remove" });
                  }}>
                  <Icon name="trash" size={18} />
                </button>
              </div>
            </div>
            {editing && edit.kind === "rename" && <form className={styles.categoryEditor} onSubmit={event => {
              event.preventDefault();
              const input = event.currentTarget.elements.namedItem("name") as HTMLInputElement;
              const value = input.value.trim();
              if (!value || value === name) {
                input.setCustomValidity(!value ? "Введите название категории." : "Введите новое название.");
                input.reportValidity();
                return;
              }
              void change(name, value).then(ok => { if (ok) requestAnimationFrame(() => createInput.current?.focus()); });
            }}>
              <label className={styles.field}>Новое название
                <input className="control" name="name" defaultValue={name} required maxLength={48} autoFocus disabled={busy}
                  onChange={event => {
                    const value = event.currentTarget.value.trim();
                    event.currentTarget.setCustomValidity(!value ? "Введите название категории." : value === name ? "Введите новое название." : "");
                    clearMessages();
                  }} />
              </label>
              <div className={styles.actions}>
                <button type="submit" className="primary-button" disabled={busy} aria-busy={savingRow}>
                  {savingRow ? "Сохраняем…" : "Сохранить название"}
                </button>
                <button type="button" className="secondary-button" disabled={busy} onClick={cancel}>Отмена</button>
              </div>
              <Feedback error={target === name ? error : undefined} />
            </form>}
            {editing && edit.kind === "remove" && <div className={styles.categoryEditor}>
              <p>Удалить категорию «{name}»?</p>
              <div className={styles.actions}>
                <button autoFocus type="button" className="secondary-button" disabled={busy} onClick={cancel}>Отмена</button>
                <button type="button" className={`option ${styles.danger}`} disabled={busy} aria-busy={savingRow}
                  onClick={() => void change(name, "").then(ok => { if (ok) requestAnimationFrame(() => createInput.current?.focus()); })}>
                  {savingRow ? "Удаляем…" : "Удалить категорию"}
                </button>
              </div>
              <Feedback error={target === name ? error : undefined} />
            </div>}
            {success?.target === name && <Feedback success={success.message} />}
          </li>;
        })}
      </ul> : <p className={styles.muted}>Категорий пока нет. Создайте первую, чтобы сгруппировать товары.</p>}
      {success && success.target === undefined && <Feedback success={success.message} />}
      {counts.size > 0 && <p className={styles.muted}>Категорию можно удалить, когда в ней нет товаров, включая архивные.</p>}
    </section>
  </div>;
}
