import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Product } from "@/entities/product";
import { sellerShop } from "@/entities/shop";
import type { Accent, Appearance, ShopSettings } from "@/shared/model/appearance";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { Storefront } from "@/widgets/storefront";
import { AppearanceConflict, useChangedFields, type AppearanceSaveProps } from "./appearance-feedback";
import type { Send } from "./dashboard";
import styles from "./dashboard.module.css";

const presets = [
  { title: "Светлый", background: "#f8f9fb", accent: "coral", sample: "#ca3929", hint: "Коралловый акцент" },
  { title: "Песочный", background: "#e8dfd3", accent: "coral", sample: "#ca3929", hint: "Коралловый акцент" },
  { title: "Шалфей", background: "#d9e3d4", accent: "olive", sample: "#486330", hint: "Оливковый акцент" },
  { title: "Графит", background: "#191b18", accent: "coral", sample: "#ff8975", hint: "Коралловый акцент" },
] as const;

const palette = [
  ["#f7f6f2", "Молочный"], ["#ffffff", "Белый"], ["#e8dfd3", "Песочный"],
  ["#d9e3d4", "Шалфей"], ["#dce7f1", "Голубой"], ["#f2dedd", "Пудровый"],
  ["#e6dff0", "Сиреневый"], ["#191b18", "Графитовый"],
];

const accents = [
  { value: "coral", label: "Коралловый" },
  { value: "olive", label: "Оливковый" },
] as const;
const hexColor = /^#[a-f0-9]{6}$/i;

type Props = AppearanceSaveProps & {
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
  const [stored, setDraft] = useState<ImageDraft>();
  const draft = stored === null && !saved ? undefined : stored;
  if (draft !== stored) setDraft(draft);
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

export function Designer({
  active, owner, products, saved, settings, published, hasConflict, onResolve, afterSave, send, busy, saving, error, setDirty, clearError,
}: Props) {
  const cover = useImage(saved.cover);
  const logo = useImage(saved.logo);
  const base = { headline: saved.headline ?? "", background: saved.background.toLowerCase(), accent: saved.accent ?? "coral" };
  const { draft, update: updateDraft, reset: resetDraft } = useChangedFields(base);
  const [warning, setWarning] = useState<ImageSlot>();
  const [result, setResult] = useState<"saved" | "cancelled" | "review">();
  const [view, setView] = useState<"edit" | "preview">("edit");
  const designer = useRef<HTMLDivElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const pulse = useRef<HTMLSpanElement>(null);
  const { headline, background: hex, accent } = { ...base, ...draft };
  const valid = hexColor.test(hex);
  const background = valid ? hex : base.background;
  const changed = Object.keys(draft).length > 0 || cover.changed || logo.changed;
  const selectedPreset = presets.find(preset => valid && background === preset.background && accent === preset.accent);

  useEffect(() => { setDirty(changed); }, [changed, setDirty]);
  useEffect(() => {
    if (!changed || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = pulse.current?.animate([
      { opacity: 0, transform: "scaleX(.25)" },
      { opacity: .9, transform: "scaleX(1)", offset: .48 },
      { opacity: 0, transform: "scaleX(1)" },
    ], { duration: 230, easing: "ease-out" });
    return () => animation?.cancel();
  }, [accent, background, changed, cover.src, headline, logo.src, view]);

  function clearMessages() {
    clearError();
    setWarning(undefined);
    setResult(previous => previous === "review" ? previous : undefined);
  }

  function changeColor(value: string) {
    clearMessages();
    updateDraft({ background: hexColor.test(value) ? value.toLowerCase() : value });
  }

  function reset() {
    clearMessages();
    setResult(undefined);
    cover.reset();
    logo.reset();
    resetDraft();
  }

  function resolve(choice: "discard" | "keep") {
    if (choice === "discard") reset();
    else {
      clearError();
      setResult("review");
    }
    onResolve(choice);
    requestAnimationFrame(() => saveButton.current?.focus());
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
      setResult("saved");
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
            aria-invalid={warning === slot} aria-describedby={slot + "-upload-help" + (warning === slot ? " " + slot + "-upload-error" : "")}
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

  const status = result === "saved" ? (published ? "Оформление сохранено и обновлено на витрине." : "Оформление сохранено.")
    : result === "cancelled" ? "Изменения отменены."
    : !valid ? "Исправьте код цвета (HEX)."
    : warning ? "Проверьте выбранное изображение."
    : result === "review" ? (changed ? "Проверьте значения. Сохранение применит ваши правки поверх новой версии."
      : "Ваши правки совпадают с сохранённым оформлением.")
    : changed ? "Есть несохранённые изменения." : undefined;

  return <div className={styles.designerFrame}>
    <div ref={designer} className={styles.designer} data-view={view}>
      <div className={styles.viewSwitch} role="group" aria-label="Режим конструктора">
        <button className="option" type="button" aria-controls="appearance-form" aria-pressed={view === "edit"} onClick={() => show("edit")}>
          <Icon name="edit" size={18} /> Оформление
        </button>
        <button className="option" type="button" aria-controls="appearance-preview" aria-pressed={view === "preview"} onClick={() => show("preview")}>
          <Icon name="phone" size={18} /> Предпросмотр
        </button>
      </div>
      <form id="appearance-form" className={styles.designForm} onSubmit={event => {
        event.preventDefault();
        if (!busy && !hasConflict && changed && valid && !warning) void save();
      }}>
        <fieldset disabled={busy}>
          <section className={styles.panel} aria-labelledby="background-title">
            <div className={styles.panelHeading}>
              <h2 id="background-title">Цвета витрины</h2>
              <p className={styles.muted}>Готовый стиль меняет фон и акцент.</p>
            </div>
            <div className={styles.presets} role="group" aria-label="Готовые стили">
              {presets.map(preset => <button key={preset.title} type="button" className={styles.preset}
                aria-pressed={preset === selectedPreset}
                onClick={() => { clearMessages(); updateDraft({ background: preset.background, accent: preset.accent }); }}>
                <span className={styles.presetSample} aria-hidden="true" style={{
                  "--sample-background": preset.background, "--sample-accent": preset.sample,
                } as CSSProperties}><span /></span>
                <span className={styles.presetLabel}><strong>{preset.title}</strong><small>{preset.hint}</small></span>
                {preset === selectedPreset && <Icon name="check" size={16} />}
              </button>)}
            </div>
            <details className={styles.fineTune}>
              <summary>Настроить цвета <Icon name="down" size={18} /></summary>
              <div className={styles.fineTuneBody}>
                <h3 className={styles.designLabel}>Фон страницы</h3>
                <div className={styles.palette} role="group" aria-label="Готовые цвета фона">
                  {palette.map(([value, name]) => <button key={value} type="button" className={styles.swatch}
                    style={{ backgroundColor: value }} title={name} aria-label={name} aria-pressed={valid && background === value}
                    onClick={() => changeColor(value)}>
                    {valid && background === value && <span><Icon name="check" size={16} /></span>}
                  </button>)}
                </div>
                <div className={styles.colorFields}>
                  <label className={styles.field}>Свой цвет
                    <input className="control" type="color" aria-label="Выбрать цвет фона" value={background}
                      onChange={event => changeColor(event.target.value)} />
                  </label>
                  <label className={styles.field}>Код цвета (HEX)
                    <input className="control" type="text" aria-invalid={!valid} aria-describedby={!valid ? "background-error" : undefined}
                      value={hex} maxLength={7} spellCheck={false} autoCapitalize="off"
                      onChange={event => changeColor(event.target.value.replace(/^([^#])/, "#$1"))} />
                  </label>
                </div>
                {!valid && <p className="feedback" role="alert" id="background-error">Введите шесть цифр или букв A–F после #, например #F7F6F2.</p>}
                <h3 className={styles.designLabel}>Акцент</h3>
                <div className={styles.actions} role="group" aria-label="Цвет акцента">
                  {accents.map(({ value, label }) => <button type="button" className="option" key={value}
                    aria-pressed={accent === value} onClick={() => { clearMessages(); updateDraft({ accent: value }); }}>
                    <span className={styles.accentDot} data-sample={value} aria-hidden="true" />
                    {label}{accent === value && <Icon name="check" size={16} />}
                  </button>)}
                </div>
                {accent !== "coral" && <button type="button" className={styles.textButton} onClick={() => {
                  clearMessages();
                  updateDraft({ accent: "coral" });
                }}>Сбросить акцент</button>}
              </div>
            </details>
          </section>
          <section className={styles.panel} aria-labelledby="content-title">
            <div className={styles.panelHeading}>
              <h2 id="content-title">Содержимое витрины</h2>
              <p className={styles.muted}>Без обложки покупатель сразу увидит каталог.</p>
            </div>
            <div className={styles.contentGroup}>
              <h3>Обложка магазина</h3>
              {cover.src && <img className={styles.cover} src={cover.src} alt="Загруженная обложка" />}
              {upload("cover")}
              <label className={styles.field}>Заголовок обложки
                <input className="control" maxLength={40} value={headline} placeholder="Необязательно"
                  onChange={event => { clearMessages(); updateDraft({ headline: event.target.value }); }} />
              </label>
            </div>
            <div className={styles.contentGroup}>
              <h3>Логотип</h3>
              <div className={styles.logoSection}>
                {logo.src && <div className={styles.avatar}><img src={logo.src} alt="Загруженный логотип" /></div>}
                <div className={styles.uploadTools}>{upload("logo")}</div>
              </div>
            </div>
          </section>
        </fieldset>
      </form>
      <section id="appearance-preview" className={styles.preview} aria-labelledby="preview-title">
        <h2 id="preview-title"><Icon name="phone" size={20} /> Предпросмотр</h2>
        <div className={styles.previewDevice}>
          <span ref={pulse} className={styles.previewPulse} aria-hidden="true" data-accent-sample={accent} />
          <div className={styles.screen} tabIndex={0} role="region" aria-label="Прокручиваемая витрина">
            <Storefront preview shop={sellerShop(owner, settings)} products={products}
              appearance={{ cover: cover.src, logo: logo.src, headline, background, accent }} />
          </div>
        </div>
      </section>
      {hasConflict ? <div className={styles.appearanceActions}>
        <AppearanceConflict heading="Оформление изменилось в другой вкладке." active={active} busy={busy}
          discard={() => resolve("discard")} keep={() => resolve("keep")} />
      </div> : <div className={styles.appearanceActions}>
        {error ? <Feedback error={error} /> : status && <p className={result === "saved" ? "feedback" : styles.muted} role="status">{status}</p>}
        <div className={styles.saveActions}>
          {result === "saved" && !published && afterSave ? <button type="button" className="primary-button" disabled={busy} onClick={afterSave}>
            К публикации <Icon name="right" size={18} />
          </button> : <button ref={saveButton} type="submit" form="appearance-form" className="primary-button"
            aria-label={saving ? "Сохраняем оформление" : "Сохранить оформление"} aria-disabled={busy || !changed || !valid || !!warning}
            aria-busy={saving}>{saving ? "Сохраняем…" : "Сохранить оформление"}</button>}
          {changed && <button type="button" className="secondary-button" disabled={busy} onClick={() => {
            reset();
            setResult("cancelled");
            saveButton.current?.focus({ preventScroll: true });
          }}>Отменить изменения</button>}
        </div>
      </div>}
    </div>
  </div>;
}
