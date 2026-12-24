import { useEffect, useState, type Ref } from "react";
import type { Product } from "@/entities/product";
import { sellerShop } from "@/entities/shop";
import type { Appearance } from "@/shared/model/appearance";
import { defaultCover, ShopLogo, Storefront } from "@/widgets/storefront";
import type { Send } from "./dashboard";
import { Icon } from "./icon";
import styles from "./dashboard.module.css";

const palette = [
  ["#f7f6f2", "Молочный"], ["#ffffff", "Белый"], ["#e8dfd3", "Песочный"],
  ["#d9e3d4", "Шалфей"], ["#dce7f1", "Голубой"], ["#f2dedd", "Пудровый"],
  ["#e6dff0", "Сиреневый"], ["#191b18", "Графитовый"],
];

type Props = {
  preview: Ref<HTMLElement>;
  owner: string;
  products: Product[];
  saved: Appearance;
  send: Send;
  busy: boolean;
  saving: boolean;
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
  clearError: () => void;
};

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
    append(form: FormData, slot: "cover" | "logo") {
      if (draft) form.set(slot, draft.file);
      if (draft === null) form.set(slot === "cover" ? "removeCover" : "removeLogo", "true");
    },
  };
}

export function Designer({ preview, owner, products, saved, send, busy, saving, dirty, setDirty, clearError }: Props) {
  const cover = useImage(saved.cover);
  const logo = useImage(saved.logo);
  const [title, setTitle] = useState<string>();
  const defaultTitle = saved.headline ?? "Новый сезон";
  const headline = title ?? defaultTitle;
  const [color, setColor] = useState<string>();
  const [warning, setWarning] = useState("");
  const [success, setSuccess] = useState(false);
  const hex = color ?? saved.background;
  const valid = /^#[a-f0-9]{6}$/i.test(hex);
  const background = valid ? hex.toLowerCase() : saved.background;
  const changed = headline !== defaultTitle || cover.changed || logo.changed || hex.toLowerCase() !== saved.background.toLowerCase();

  useEffect(() => {
    setDirty(changed);
    if (!changed) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed, setDirty]);

  function clearMessages() {
    clearError();
    setWarning("");
    setSuccess(false);
  }

  function reset() {
    clearMessages();
    cover.reset();
    logo.reset();
    setTitle(undefined);
    setColor(undefined);
  }

  async function save() {
    clearMessages();
    const form = new FormData();
    form.set("background", background);
    form.set("headline", headline);
    cover.append(form, "cover");
    logo.append(form, "logo");
    if (await send("appearance", form)) {
      reset();
      setSuccess(true);
    }
  }

  function upload(slot: "cover" | "logo") {
    const image = slot === "cover" ? cover : logo;
    const label = slot === "cover" ? "обложку" : "логотип";
    return <div className={styles.uploadTools}>
      <label className={styles.upload}>
        <Icon name="upload" size={16} />{image.src ? "Заменить" : "Загрузить"} {label}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
          const file = event.target.files?.[0];
          if (!file) return;
          event.target.value = "";
          clearMessages();
          if (file.size > 8 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            setWarning("Выберите JPG, PNG или WebP до 8 МБ.");
            return;
          }
          image.set(file);
        }} />
      </label>
      {image.src && <button type="button" className={styles.remove} aria-label={"Удалить " + label}
        onClick={() => { clearMessages(); image.set(); }}><Icon name="trash" size={16} /></button>}
    </div>;
  }

  return <div className={styles.designer}>
    <form className={styles.settings} onSubmit={event => { event.preventDefault(); if (dirty && valid) void save(); }}>
      <fieldset disabled={busy}>
        <section>
          <h2>Обложка магазина</h2>
          <div className={styles.banner}>
            <img src={cover.src ?? defaultCover} alt="Обложка магазина" />
            {upload("cover")}
          </div>
          <p>JPG, PNG или WebP до 8 МБ</p>
          <label className={styles.title}>Заголовок обложки
            <input maxLength={40} value={headline} placeholder="Без заголовка"
              onChange={event => { clearMessages(); setTitle(event.target.value); }} />
          </label>
        </section>
        <section className={styles.logoSection}>
          <div className={styles.avatar}><ShopLogo name={owner} src={logo.src} /></div>
          <div>
            <h2>Логотип</h2>
            {upload("logo")}
          </div>
        </section>
        <section>
          <h2>Цвет фона</h2>
          <div className={styles.palette}>
            {palette.map(([value, name]) => <button key={value} type="button" style={{ backgroundColor: value }}
              title={name} aria-label={name} aria-pressed={valid && background === value} onClick={() => {
                clearMessages();
                setColor(value);
              }}>{valid && background === value && <Icon name="check" size={16} />}</button>)}
          </div>
          <div className={styles.hex}>
            <label style={{ backgroundColor: background }}>
              <input aria-label="Выбрать свой цвет" type="color" value={background}
                onChange={event => { clearMessages(); setColor(event.target.value); }} />
            </label>
            <input type="text" aria-label="Цвет фона в HEX" aria-invalid={!valid} value={hex} maxLength={7}
              spellCheck={false} onChange={event => {
                clearMessages();
                setColor(event.target.value.replace(/^([^#])/, "#$1"));
              }} />
            <span>HEX</span>
          </div>
          {!valid && <p role="alert">Введите шесть цифр или букв A–F после #.</p>}
        </section>
        <div className={styles.save}>
          {warning && <p role="alert">{warning}</p>}
          <button type="submit" disabled={!dirty || !valid}>
            <Icon name="check" /> <span aria-live="polite">{saving ? "Сохраняем…" : success ? "Сохранено" : "Сохранить изменения"}</span>
          </button>
          {dirty && <button type="button" title="Отменить изменения" aria-label="Отменить изменения" onClick={reset}><Icon name="reset" /></button>}
        </div>
      </fieldset>
    </form>
    <section ref={preview} className={styles.preview} aria-label="Предпросмотр витрины">
      <h2><Icon name="phone" size={17} /> Предпросмотр</h2>
      <button className={styles.jump} onClick={() => window.scrollTo(0, 0)}>К настройкам ↑</button>
      <div className={styles.screen} tabIndex={0} aria-label="Прокрутить витрину">
        <Storefront preview shop={sellerShop(owner)} products={products}
          appearance={{ cover: cover.src, logo: logo.src, headline, background }} />
      </div>
    </section>
  </div>;
}
