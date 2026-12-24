import { useEffect, useRef, useState } from "react";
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
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);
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

  function jumpTo(target: HTMLHeadingElement | null) {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  }

  function upload(slot: ImageSlot) {
    const image = slot === "cover" ? cover : logo;
    const label = slot === "cover" ? "обложку" : "логотип";
    return <>
      <div className={styles.actions}>
        <label className={`secondary-button ${styles.upload}`} data-disabled={busy}>
          <Icon name="upload" size={18} /> {image.src ? "Заменить" : "Загрузить"} {label}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
            aria-invalid={warning === slot} aria-describedby={slot + "-upload-help"} onChange={event => {
              const file = event.target.files?.[0];
              if (!file) return;
              event.target.value = "";
              clearMessages();
              if (file.size > 8 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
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
      {warning === slot && <Feedback error="Выберите изображение в формате JPG, PNG или WebP размером до 8 МБ." />}
    </>;
  }

  return <div className={styles.designer}>
    <button className={`secondary-button ${styles.previewJump}`} type="button" onClick={() => jumpTo(previewHeading.current)}>
      <Icon name="phone" size={18} /> К предпросмотру
    </button>
    <form className={styles.designForm} onSubmit={event => {
      event.preventDefault();
      if (changed && valid && !warning) void save();
    }}>
      <fieldset disabled={busy}>
        <section className={styles.panel} aria-labelledby="cover-title">
          <h2 id="cover-title" ref={editorHeading} tabIndex={-1}>Обложка магазина</h2>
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
          <h2 id="background-title">Цвет фона</h2>
          <div className={styles.palette} role="group" aria-label="Готовые цвета фона">
            {palette.map(([value, name]) => <button key={value} type="button" className={styles.swatch}
              style={{ backgroundColor: value }} title={name} aria-label={name} aria-pressed={valid && background === value}
              onClick={() => { clearMessages(); setColor(value); }}>
              {valid && background === value && <span><Icon name="check" size={16} /></span>}
            </button>)}
          </div>
          <div className={styles.colorFields}>
            <label className={styles.picker} title="Выбрать цвет">
              <span className="sr-only">Выбрать цвет фона</span>
              <input type="color" value={background} onChange={event => { clearMessages(); setColor(event.target.value); }} />
            </label>
            <label className={styles.field}>Цвет в HEX
              <input className="control" type="text" aria-invalid={!valid} aria-describedby={valid ? undefined : "background-error"}
                value={hex} maxLength={7} spellCheck={false} onChange={event => {
                  clearMessages();
                  setColor(event.target.value.replace(/^([^#])/, "#$1"));
                }} />
            </label>
          </div>
          {!valid && <p className="feedback" role="alert" id="background-error">Введите шесть цифр или букв A–F после #.</p>}
        </section>
        <section className={styles.panel} aria-labelledby="accent-title">
          <h2 id="accent-title">Акцент витрины</h2>
          <p className={styles.muted}>Цвет кнопок, ссылок и выбранных элементов на витрине.</p>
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
        <div className={styles.formFooter}>
          <div className={styles.actions}>
            <button type="submit" className="primary-button" disabled={!changed || !valid || !!warning} aria-busy={saving}>
              {!saving && <Icon name="check" size={18} />}
              {saving ? "Сохраняем…" : "Сохранить оформление"}
            </button>
            {changed && <button type="button" className="secondary-button" onClick={reset}>Отменить изменения</button>}
          </div>
          <Feedback error={error} success={success ? "Оформление сохранено." : undefined} />
        </div>
      </fieldset>
    </form>
    <section className={styles.preview} aria-labelledby="preview-title">
      <h2 id="preview-title" ref={previewHeading} tabIndex={-1}><Icon name="phone" size={20} /> Предпросмотр</h2>
      <div className={styles.screen} tabIndex={0} role="region" aria-label="Прокручиваемая витрина">
        <Storefront preview shop={sellerShop(owner, settings)} products={products}
          appearance={{ cover: cover.src, logo: logo.src, headline, background, accent }} />
      </div>
      <button className={`secondary-button ${styles.previewJump}`} type="button" onClick={() => jumpTo(editorHeading.current)}>
        К настройкам оформления
      </button>
    </section>
  </div>;
}
