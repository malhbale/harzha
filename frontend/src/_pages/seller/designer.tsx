import { useCallback, useEffect, useRef, useState } from "react";
import type { Product } from "@/entities/product";
import { sellerShop } from "@/entities/shop";
import type { Accent, Appearance, ShopSettings } from "@/shared/model/appearance";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { defaultCover, ShopLogo, Storefront } from "@/widgets/storefront";
import type { Send } from "./dashboard";
import styles from "./dashboard.module.css";

const palette = [
  ["#f7f6f2", "Молочный"], ["#ffffff", "Белый"], ["#e8dfd3", "Песочный"],
  ["#d9e3d4", "Шалфей"], ["#dce7f1", "Голубой"], ["#f2dedd", "Пудровый"],
  ["#e6dff0", "Сиреневый"], ["#191b18", "Графитовый"],
];

const accents = [
  { value: "coral", label: "Коралловый" },
  { value: "olive", label: "Оливковый" },
] as const;

type Props = {
  owner: string;
  products: Product[];
  saved: Appearance;
  settings: ShopSettings;
  send: Send;
  busy: boolean;
  saving: boolean;
  error?: string;
  setDirty: (dirty: boolean) => void;
  clearError: () => void;
};

type ImageSlot = "cover" | "logo";
type ImageDraft = { file: File; url: string } | null;

function useImage(saved?: string) {
  const [draft, setDraft] = useState<ImageDraft>();
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url); }, [draft]);
  return {
    src: draft === undefined ? saved : draft?.url,
    changed: draft !== undefined,
    set(file?: File) {
      setDraft(file ? { file, url: URL.createObjectURL(file) } : saved ? null : undefined);
    },
    reset() { setDraft(undefined); },
    append(form: FormData, slot: ImageSlot) {
      if (draft) form.set(slot, draft.file);
      if (draft === null) form.set(slot === "cover" ? "removeCover" : "removeLogo", "true");
    },
  };
}

export function Designer({ owner, products, saved, settings, send, busy, saving, error, setDirty, clearError }: Props) {
  const cover = useImage(saved.cover);
  const logo = useImage(saved.logo);
  const [title, setTitle] = useState<string>();
  const [color, setColor] = useState<string>();
  const [accentDraft, setAccent] = useState<Accent>();
  const [warning, setWarning] = useState<ImageSlot>();
  const [success, setSuccess] = useState(false);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const designer = useRef<HTMLDivElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const formElement = useRef<HTMLFormElement>(null);
  const viewSwitch = useRef<HTMLDivElement>(null);
  const actionBar = useRef<HTMLDivElement>(null);
  const defaultTitle = saved.headline ?? "Новый сезон";
  const headline = title ?? defaultTitle;
  const hex = color ?? saved.background;
  const valid = /^#[a-f0-9]{6}$/i.test(hex);
  const background = valid ? hex.toLowerCase() : saved.background;
  const savedAccent = saved.accent ?? "coral";
  const accent = accentDraft ?? savedAccent;
  const changed = headline !== defaultTitle || cover.changed || logo.changed ||
    hex.toLowerCase() !== saved.background.toLowerCase() || accent !== savedAccent;

  useEffect(() => {
    setDirty(changed);
    if (!changed) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed, setDirty]);

  const revealField = useCallback(() => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !formElement.current?.contains(active)) return;
    const bounds = (active.closest("label") ?? active).getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
    const switchBounds = viewSwitch.current?.getBoundingClientRect();
    const actionBounds = actionBar.current?.getBoundingClientRect();
    const top = Math.max(viewportTop, switchBounds?.bottom ?? 0) + 8;
    const bottom = Math.min(viewportBottom, actionBounds?.top ?? viewportBottom) - 8;

    if (bottom - top < bounds.height) return;
    let targetBottom = bounds.bottom;
    if (active.getAttribute("aria-invalid") === "true") {
      const descriptions = active.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
      for (const id of descriptions) {
        const descriptionBottom = document.getElementById(id)?.getBoundingClientRect().bottom ?? targetBottom;
        if (descriptionBottom - bounds.top <= bottom - top) {
          targetBottom = Math.max(targetBottom, descriptionBottom);
        }
      }
    }

    if (targetBottom > bottom) window.scrollBy(0, targetBottom - bottom);
    else if (bounds.top < top) window.scrollBy(0, bounds.top - top);
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(revealField);
    if (actionBar.current) observer.observe(actionBar.current);
    if (viewSwitch.current) observer.observe(viewSwitch.current);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", revealField);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener("resize", revealField);
    };
  }, [revealField]);

  useEffect(() => {
    if (valid && !warning) return;
    const frame = requestAnimationFrame(revealField);
    return () => cancelAnimationFrame(frame);
  }, [valid, warning, revealField]);

  function clearMessages() {
    clearError();
    setWarning(undefined);
    setSuccess(false);
  }

  function reset() {
    clearMessages();
    cover.reset();
    logo.reset();
    setTitle(undefined);
    setColor(undefined);
    setAccent(undefined);
  }

  async function save() {
    clearMessages();
    const form = new FormData();
    form.set("background", background);
    form.set("accent", accent);
    form.set("headline", headline);
    cover.append(form, "cover");
    logo.append(form, "logo");
    if (await send("appearance", form)) {
      reset();
      setSuccess(true);
    }
  }

  function show(next: typeof view) {
    if (view === next) return;
    setView(next);
    requestAnimationFrame(() => designer.current?.scrollIntoView({ block: "start" }));
  }

  function upload(slot: ImageSlot) {
    const image = slot === "cover" ? cover : logo;
    const label = slot === "cover" ? "обложку" : "логотип";
    return <>
      <div className={styles.actions}>
        <label className={`secondary-button ${styles.upload}`} data-disabled={busy}>
          <Icon name="upload" size={18} /> {image.src ? "Заменить" : "Загрузить"} {label}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
              aria-invalid={warning === slot}
              aria-describedby={slot + "-upload-help" + (warning === slot ? " " + slot + "-upload-error" : "")}
              onChange={event => {
              const file = event.target.files?.[0];
              if (!file) return;
              event.target.value = "";
              clearMessages();
              if (!file.size || file.size > 8 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                setWarning(slot);
                return;
              }
              image.set(file);
            }} />
        </label>
        {image.src && <button type="button" className={`icon-button ${styles.danger}`} aria-label={"Удалить " + label}
          title={"Удалить " + label} onClick={() => { clearMessages(); image.set(); }}>
          <Icon name="trash" size={18} />
        </button>}
      </div>
      <p className={styles.muted} id={slot + "-upload-help"}>JPG, PNG или WebP до 8 МБ.</p>
      {warning === slot && <div id={slot + "-upload-error"}>
        <Feedback error="Выберите изображение в формате JPG, PNG или WebP размером до 8 МБ." />
      </div>}
    </>;
  }

  const status = success ? "Оформление сохранено." : !valid ? "Исправьте код цвета (HEX)."
    : warning ? "Проверьте выбранное изображение." : changed ? "Есть несохранённые изменения" : "Все изменения сохранены";

  return <div ref={designer} className={styles.designer} data-view={view}>
    <div ref={viewSwitch} className={styles.viewSwitch} role="group" aria-label="Режим конструктора">
      <button className="option" type="button" aria-controls="appearance-form" aria-pressed={view === "edit"} onClick={() => show("edit")}>
        <Icon name="edit" size={18} /> Оформление
      </button>
      <button className="option" type="button" aria-controls="appearance-preview" aria-pressed={view === "preview"} onClick={() => show("preview")}>
        <Icon name="phone" size={18} /> Предпросмотр
      </button>
    </div>
    <form id="appearance-form" ref={formElement} className={styles.designForm}
      onFocus={() => requestAnimationFrame(revealField)} onSubmit={event => {
      event.preventDefault();
      if (!busy && changed && valid && !warning) void save();
    }}>
      <fieldset disabled={busy}>
        <section className={styles.panel} aria-labelledby="cover-title">
          <h2 id="cover-title">Обложка магазина</h2>
          <img className={styles.cover} src={cover.src ?? defaultCover} alt="" />
          {upload("cover")}
          <label className={styles.field}>Заголовок обложки
            <input className="control" maxLength={40} value={headline} placeholder="Без заголовка"
              onChange={event => { clearMessages(); setTitle(event.target.value); }} />
          </label>
        </section>
        <section className={styles.panel} aria-labelledby="logo-title">
          <h2 id="logo-title">Логотип</h2>
          <div className={styles.logoSection}>
            <div className={styles.avatar} aria-hidden="true"><ShopLogo name={owner} src={logo.src} /></div>
            <div className={styles.uploadTools}>{upload("logo")}</div>
          </div>
        </section>
        <section className={styles.panel} aria-labelledby="background-title">
          <h2 id="background-title">Цвета витрины</h2>
          <h3 className={styles.designLabel}>Фон страницы</h3>
          <div className={styles.palette} role="group" aria-label="Готовые цвета фона">
            {palette.map(([value, name]) => <button key={value} type="button" className={styles.swatch}
              style={{ backgroundColor: value }} title={name} aria-label={name} aria-pressed={valid && background === value}
              onClick={() => { clearMessages(); setColor(value); }}>
              {valid && background === value && <span><Icon name="check" size={16} /></span>}
            </button>)}
          </div>
          <div className={styles.colorFields}>
            <label className={styles.field}>Свой цвет
              <input className="control" type="color" aria-label="Выбрать цвет фона" value={background}
                onChange={event => { clearMessages(); setColor(event.target.value); }} />
            </label>
            <label className={styles.field}>Код цвета (HEX)
              <input className="control" type="text" aria-invalid={!valid} aria-describedby={valid ? undefined : "background-error"}
                value={hex} maxLength={7} spellCheck={false} onChange={event => {
                  clearMessages();
                  setColor(event.target.value.replace(/^([^#])/, "#$1"));
                }} />
            </label>
          </div>
          {!valid && <p className="feedback" role="alert" id="background-error">Введите шесть цифр или букв A–F после #, например #F7F6F2.</p>}
          <h3 className={styles.designLabel}>Акцент</h3>
          <p className={styles.muted}>Цвет кнопок, ссылок и отметок выбора.</p>
          <div className={styles.actions} role="group" aria-label="Цвет акцента">
            {accents.map(({ value, label }) => <button type="button" className="option" key={value}
              aria-pressed={accent === value} onClick={() => { clearMessages(); setAccent(value); }}>
              <span className={styles.accentDot} data-sample={value} aria-hidden="true" />
              {label}
              {accent === value && <Icon name="check" size={16} />}
            </button>)}
          </div>
          {accent !== "coral" && <button type="button" className={styles.textButton} onClick={() => {
            clearMessages();
            setAccent("coral");
          }}>Сбросить акцент</button>}
        </section>
      </fieldset>
    </form>
    <section id="appearance-preview" className={styles.preview} aria-labelledby="preview-title">
      <h2 id="preview-title"><Icon name="phone" size={20} /> Предпросмотр</h2>
      <div className={styles.screen} tabIndex={0} role="region" aria-label="Прокручиваемая витрина">
        <Storefront preview shop={sellerShop(owner, settings)} products={products}
          appearance={{ cover: cover.src, logo: logo.src, headline, background, accent }} />
      </div>
    </section>
    <div ref={actionBar} className={styles.appearanceActions}>
      <div className={styles.appearanceStatus}>
        {error ? <Feedback error={error} /> : <p role="status">{status}</p>}
      </div>
      <div className={styles.saveActions}>
        <button ref={saveButton} type="submit" form="appearance-form" className="primary-button"
          aria-label={saving ? "Сохраняем оформление" : "Сохранить оформление"} aria-disabled={busy || !changed || !valid || !!warning}
          aria-busy={saving}>
          {saving ? "Сохраняем…" : <>Сохранить<span className={styles.actionDetail}>оформление</span></>}
        </button>
        {changed && <button type="button" className="secondary-button" aria-label="Отменить изменения" disabled={busy} onClick={() => {
          saveButton.current?.focus({ preventScroll: true });
          reset();
        }}>Отменить<span className={styles.actionDetail}>изменения</span></button>}
      </div>
    </div>
  </div>;
}
