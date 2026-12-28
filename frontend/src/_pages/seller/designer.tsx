import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { showcaseProducts, type Product } from "@/entities/product";
import { sellerShop } from "@/entities/shop";
import {
  defaultPresentation, MAX_ANNOUNCEMENT_LENGTH, type Appearance, type ShopSettings, type StorePresentation,
} from "@/shared/model/appearance";
import { CatalogImage } from "@/shared/ui/catalog-image";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { Storefront } from "@/widgets/storefront";
import { AppearanceConflict, useChangedFields, type AppearanceSaveProps } from "./appearance-feedback";
import { CardSettings, DesignChoice } from "./presentation-controls";
import { FeaturedProducts } from "./featured-products";
import type { Send } from "./dashboard";
import styles from "./dashboard.module.css";
import controls from "./presentation.module.css";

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
const examples = showcaseProducts.slice(0, 4);

type Props = AppearanceSaveProps & {
  owner: string;
  products: Product[];
  categoryOrder: string[];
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

// A change can replace the focused button, move the sticky footer or shorten
// the form. Resolve the visible target after React has updated the layout.
function focusControl(ref: RefObject<HTMLElement | null>) {
  requestAnimationFrame(() => {
    const control = ref.current;
    if (!control?.getClientRects().length || document.querySelector("dialog[open]")) return;
    control.focus({ preventScroll: true });
    const { left, top, width, height } = control.getBoundingClientRect();
    if (!control.contains(document.elementFromPoint(left + width / 2, top + height / 2))) {
      control.scrollIntoView({ block: "center", behavior: "instant" });
    }
  });
}

function useImage(saved?: string) {
  const input = useRef<HTMLInputElement>(null);
  const [stored, setDraft] = useState<ImageDraft>();
  const draft = stored === null && !saved ? undefined : stored;
  if (draft !== stored) setDraft(draft);
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url); }, [draft]);
  return {
    input,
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
  active, owner, products, categoryOrder, saved, settings, published, hasConflict, onResolve, afterSave,
  send, busy, saving, error, setDirty, clearError,
}: Props) {
  const cover = useImage(saved.cover);
  const logo = useImage(saved.logo);
  const base = { headline: saved.headline ?? "", background: saved.background.toLowerCase(), accent: saved.accent ?? "coral" };
  const { draft, update: updateDraft, reset: resetDraft } = useChangedFields(base);
  const savedPresentation = saved.presentation ?? defaultPresentation;
  const layout = useChangedFields(savedPresentation);
  const presentation = { ...savedPresentation, ...layout.draft };
  const { coverMode, coverFocus, announcement, featured } = presentation;
  const missingProduct = featured.some(id => !products.some(item => item.id === id));
  const [warning, setWarning] = useState<ImageSlot>();
  const [result, setResult] = useState<"saved" | "cancelled" | "review">();
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [previewChange, setPreviewChange] = useState<{ target: "top" | "products" }>();
  const designer = useRef<HTMLDivElement>(null);
  const editOffset = useRef(0);
  const saveButton = useRef<HTMLButtonElement>(null);
  const coralButton = useRef<HTMLButtonElement>(null);
  const pulse = useRef<HTMLSpanElement>(null);
  const { headline, background: hex, accent } = { ...base, ...draft };
  const valid = hexColor.test(hex);
  const background = valid ? hex : base.background;
  const changed = Object.keys(draft).length > 0 || Object.keys(layout.draft).length > 0 || cover.changed || logo.changed;
  const canSave = changed && valid && !warning && !missingProduct;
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
  }, [accent, background, changed, cover.src, headline, logo.src, view, layout.draft]);

  function clearMessages() {
    clearError();
    setWarning(undefined);
    setResult(previous => previous === "review" ? previous : undefined);
  }

  function changeColor(value: string) {
    clearMessages();
    updateDraft({ background: hexColor.test(value) ? value.toLowerCase() : value });
  }

  function changeLayout(patch: Partial<StorePresentation>) {
    clearError();
    setResult(previous => previous === "review" ? previous : undefined);
    layout.update(patch);
    setPreviewChange({ target: "announcement" in patch || "coverFocus" in patch || "coverMode" in patch ? "top" : "products" });
  }

  function reset() {
    clearMessages();
    setResult(undefined);
    cover.reset();
    logo.reset();
    resetDraft();
    layout.reset();
    setPreviewChange({ target: "top" });
  }

  function resolve(choice: "discard" | "keep") {
    if (choice === "discard") reset();
    else {
      clearError();
      setResult("review");
    }
    onResolve(choice);
    focusControl(saveButton);
  }

  async function save() {
    clearMessages();
    const form = new FormData();
    form.set("background", background);
    form.set("accent", accent);
    form.set("headline", headline);
    if (Object.keys(layout.draft).length) form.set("presentation", JSON.stringify(layout.draft));
    cover.append(form, "cover");
    logo.append(form, "logo");
    if (await send("appearance", form)) {
      reset();
      setResult("saved");
      focusControl(saveButton);
    }
  }

  function show(next: typeof view) {
    if (view === next) return;
    if (view === "edit") editOffset.current = Math.max(0, -(designer.current?.getBoundingClientRect().top ?? 0));
    if (next === "preview") setPreviewChange(previous => previous && { ...previous });
    setView(next);
    requestAnimationFrame(() => {
      if (!designer.current) return;
      window.scrollBy({
        top: designer.current.getBoundingClientRect().top + (next === "edit" ? editOffset.current : 0),
        behavior: "instant",
      });
    });
  }

  function upload(slot: ImageSlot) {
    const image = slot === "cover" ? cover : logo;
    const label = slot === "cover" ? "обложку" : "логотип";
    return <>
      <div className={styles.actions}>
        <label className={`secondary-button ${styles.upload}`} data-disabled={busy}>
          <Icon name="upload" size={18} /> {image.src ? "Заменить" : "Загрузить"} {label}
          <input ref={image.input} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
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
              setPreviewChange({ target: "top" });
            }} />
        </label>
        {image.src && <button type="button" className={`icon-button ${styles.danger}`} aria-label={"Удалить " + label}
          title={"Удалить " + label} onClick={() => {
            clearMessages();
            image.set();
            setPreviewChange({ target: "top" });
            focusControl(image.input);
          }}>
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
    : missingProduct ? "Уберите недоступный товар в разделе «Первые товары»."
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
        if (!busy && !hasConflict && canSave) void save();
      }}>
        <fieldset disabled={busy}>
          <section className={styles.panel} aria-labelledby="catalog-layout-title">
            <h2 id="catalog-layout-title">Карточки товаров</h2>
            <CardSettings presentation={presentation} update={changeLayout} />
          </section>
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
                    ref={value === "coral" ? coralButton : undefined}
                    aria-pressed={accent === value} onClick={() => { clearMessages(); updateDraft({ accent: value }); }}>
                    <span className={styles.accentDot} data-sample={value} aria-hidden="true" />
                    {label}{accent === value && <Icon name="check" size={16} />}
                  </button>)}
                </div>
                {accent !== "coral" && <button type="button" className={styles.textButton} onClick={() => {
                  clearMessages();
                  updateDraft({ accent: "coral" });
                  focusControl(coralButton);
                }}>Сбросить акцент</button>}
              </div>
            </details>
          </section>
          <section className={styles.panel} aria-labelledby="featured-title">
            <h2 id="featured-title">Первые товары</h2>
            <FeaturedProducts products={products} ids={featured} onChange={ids => changeLayout({ featured: ids })} />
          </section>
          <section className={styles.panel} aria-labelledby="content-title">
            <div className={styles.panelHeading}>
              <h2 id="content-title">Содержимое витрины</h2>
            </div>
            <div className={styles.contentGroup}>
              <label className={styles.field} htmlFor="shop-announcement">Объявление над каталогом</label>
              <input className="control" id="shop-announcement" placeholder="Например, доставка в подарок" value={announcement}
                maxLength={MAX_ANNOUNCEMENT_LENGTH} aria-describedby="announcement-help"
                onChange={event => changeLayout({ announcement: event.target.value })} />
              <p id="announcement-help" className={styles.muted}>Оставьте пустым, чтобы скрыть. {announcement.length}/{MAX_ANNOUNCEMENT_LENGTH}</p>
            </div>
            <div className={styles.contentGroup}>
              <DesignChoice title="Обложка магазина" value={coverMode} onChange={coverMode => changeLayout({ coverMode })} options={[
                { value: "carousel", label: "Подборка" },
                { value: "banner", label: "Баннер" },
                { value: "hidden", label: "Скрыть" },
              ]} />
              <p className={styles.muted}>{coverMode === "hidden"
                ? "Фото и заголовок хранятся в кабинете. Покупатель их не увидит."
                : coverMode === "banner" ? "Одно фото с заголовком и кнопкой перехода к товарам."
                : "На обложке можно листать первые три товара каталога."}</p>
              {cover.src && <CatalogImage className={styles.cover} src={cover.src} alt="Загруженная обложка"
                sizes="min(54rem, calc(100vw - 32px))" maxWidth={1280} />}
              {upload("cover")}
              {cover.src && coverMode !== "hidden" && <DesignChoice title="Что оставить в кадре" value={coverFocus}
                onChange={coverFocus => changeLayout({ coverFocus })} options={[
                  { value: "top", label: "Верх" }, { value: "center", label: "Центр" }, { value: "bottom", label: "Низ" },
                ]} />}
              <label className={styles.field}>Заголовок обложки
                <input className="control" maxLength={40} value={headline} placeholder="Необязательно"
                  onChange={event => {
                    clearMessages();
                    updateDraft({ headline: event.target.value });
                    setPreviewChange({ target: "top" });
                  }} />
              </label>
            </div>
            <div className={styles.contentGroup}>
              <h3>Логотип</h3>
              <div className={styles.logoSection}>
                {logo.src && <div className={styles.avatar}>
                  <CatalogImage src={logo.src} alt="Загруженный логотип" sizes="48px" maxWidth={192} />
                </div>}
                <div className={styles.uploadTools}>{upload("logo")}</div>
              </div>
            </div>
          </section>
        </fieldset>
      </form>
      <div className={styles.designSide}>
        <section id="appearance-preview" className={styles.preview} aria-labelledby="preview-title">
          <h2 id="preview-title"><Icon name="phone" size={20} /> Предпросмотр</h2>
          {!products.length && <p className={styles.muted}>Показаны примеры. На витрине появятся только ваши товары.</p>}
          <div className={styles.previewDevice}>
            <span ref={pulse} className={styles.previewPulse} aria-hidden="true" data-accent-sample={accent} />
            <div className={styles.screen} tabIndex={0} role="region" aria-label="Прокручиваемая витрина">
              <Storefront key={products.length ? "shop" : "examples"} preview previewChange={previewChange}
                categoryOrder={products.length ? categoryOrder : undefined}
                shop={sellerShop(owner, settings)} products={products.length ? products : examples}
                appearance={{ cover: cover.src, logo: logo.src, headline: headline.trim(), background, accent, presentation }} />
            </div>
          </div>
        </section>
        {hasConflict ? <div className={styles.appearanceActions}>
          <AppearanceConflict heading="Оформление изменилось в другой вкладке." active={active} busy={busy}
            discard={() => resolve("discard")} keep={() => resolve("keep")} />
        </div> : <div className={styles.appearanceActions} data-pinned={changed || !!status || !!error}>
          {error ? <Feedback error={error} /> : status && <p className={result === "saved" ? "feedback" : styles.muted} role="status">{status}</p>}
          <div className={styles.saveActions}>
            {result === "saved" && !published && afterSave ? <button type="button" ref={saveButton} className="primary-button" disabled={busy} onClick={afterSave}>
              К публикации <Icon name="right" size={18} />
            </button> : <button ref={saveButton} type="submit" form="appearance-form" className="primary-button"
              aria-label={saving ? "Сохраняем оформление" : "Сохранить оформление"} aria-disabled={busy || !canSave}
              aria-busy={saving}>{saving ? "Сохраняем…" : <>Сохранить<span className={controls.buttonSuffix}> оформление</span></>}</button>}
            {changed && <button type="button" className="secondary-button" aria-label="Отменить изменения" disabled={busy} onClick={() => {
              reset();
              setResult("cancelled");
              focusControl(saveButton);
            }}>Отменить<span className={controls.buttonSuffix}> изменения</span></button>}
          </div>
        </div>}
      </div>
    </div>
  </div>;
}
