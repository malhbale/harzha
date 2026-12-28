import { useEffect, useRef, useState, type RefObject } from "react";
import { showcaseProducts, type Product } from "@/entities/product";
import { sellerShop } from "@/entities/shop";
import {
  defaultPresentation, MAX_ANNOUNCEMENT_LENGTH, MAX_PINNED_PRODUCTS, type Appearance, type ShopSettings, type StorePresentation,
} from "@/shared/model/appearance";
import { CatalogImage } from "@/shared/ui/catalog-image";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import { featuredFirst, Storefront, type PreviewAction } from "@/widgets/storefront";
import { AppearanceConflict, useChangedFields, type AppearanceSaveProps } from "./appearance-feedback";
import { CardSettings, DesignChoice } from "./presentation-controls";
import { FeaturedProducts } from "./featured-products";
import { catalogStyle, hexColor, keepManualStyle, previousStyle, sameStyle, type CatalogStyle, type StyleHistory } from "./catalog-style";
import { DesignColors } from "./design-colors";
import { DesignSection } from "./design-section";
import { StyleGallery } from "./style-gallery";
import type { Send } from "./dashboard";
import styles from "./dashboard.module.css";
import controls from "./presentation.module.css";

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
function focusControl(...refs: RefObject<HTMLElement | null>[]) {
  requestAnimationFrame(() => {
    const control = refs.find(ref => ref.current?.getClientRects().length)?.current;
    if (!control || document.querySelector("dialog[open]")) return;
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
  const [result, setResult] = useState<"saved" | "cancelled" | "review" | "restored">();
  const [beforeTemplate, setBeforeTemplate] = useState<CatalogStyle>();
  const [history, setHistory] = useState<StyleHistory>();
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [previewAction, setPreviewAction] = useState<PreviewAction>();
  const designer = useRef<HTMLDivElement>(null);
  const editOffset = useRef(0);
  const saveButton = useRef<HTMLButtonElement>(null);
  const publicLink = useRef<HTMLAnchorElement>(null);
  const templateTitle = useRef<HTMLHeadingElement>(null);
  const pulse = useRef<HTMLSpanElement>(null);
  const { headline, background: hex, accent } = { ...base, ...draft };
  const valid = hexColor.test(hex);
  const background = valid ? hex : base.background;
  const changed = Object.keys(draft).length > 0 || Object.keys(layout.draft).length > 0 || cover.changed || logo.changed;
  const canSave = changed && valid && !warning && !missingProduct;
  const samples = featuredFirst(products.length ? products : examples, featured).slice(0, 2);
  const currentStyle = catalogStyle(hex, accent, presentation);
  const savedStyle = catalogStyle(base.background, base.accent, savedPresentation);
  const previous = !changed && !warning && !hasConflict ? previousStyle(history, savedStyle) : undefined;
  const cardSummary = [
    presentation.layout === "list" ? "Список" : "Сетка",
    { adaptive: "Авто", square: "Квадрат", portrait: "Портрет" }[presentation.ratio],
    presentation.fit === "cover" ? "Заполнить" : "Целиком",
    presentation.corners === "straight" ? "Прямые углы" : "Скруглённые углы",
  ].join(" · ");
  const coverSummary = coverMode === "hidden" ? "Скрыта"
    : !cover.src ? (headline.trim() ? "Только заголовок" : "Без обложки")
    : coverMode === "carousel" ? "Подборка" : "Баннер";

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
    setResult(previous => previous === "review" ? previous : undefined);
  }

  function applyStyle(style: CatalogStyle) {
    if (sameStyle(style, currentStyle)) return;
    clearMessages();
    const { background, accent, ...cards } = style;
    setBeforeTemplate(previous => previous ?? currentStyle);
    updateDraft({ background, accent });
    layout.update(cards);
    setPreviewAction({ kind: "edit", target: "products" });
  }

  function changeLayout(patch: Partial<StorePresentation>) {
    clearMessages();
    if ("layout" in patch || "ratio" in patch || "fit" in patch || "corners" in patch) {
      setBeforeTemplate(previous => keepManualStyle(previous, patch));
    }
    layout.update(patch);
    setPreviewAction({ kind: "edit", target: "announcement" in patch || "coverFocus" in patch || "coverMode" in patch ? "top" : "products" });
  }

  function reset() {
    clearMessages();
    setResult(undefined);
    setWarning(undefined);
    setBeforeTemplate(undefined);
    cover.reset();
    logo.reset();
    resetDraft();
    layout.reset();
    setPreviewAction({ kind: "edit", target: "top" });
  }

  function resolve(choice: "discard" | "keep") {
    setHistory(undefined);
    setBeforeTemplate(undefined);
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
      setHistory({ previous: savedStyle, applied: currentStyle });
      setResult("saved");
      // A parallel publication can change the next action in this response.
      focusControl(publicLink, saveButton);
    }
  }

  function show(next: typeof view) {
    if (view === next) return;
    if (view === "edit") editOffset.current = Math.max(0, -(designer.current?.getBoundingClientRect().top ?? 0));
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
              if (warning === slot) setWarning(undefined);
              image.set(file);
              setPreviewAction({ kind: "edit", target: "top" });
            }} />
        </label>
        {image.src && <button type="button" className={`icon-button ${styles.danger}`} aria-label={"Удалить " + label}
          title={"Удалить " + label} onClick={() => {
            clearMessages();
            if (warning === slot) setWarning(undefined);
            image.set();
            setPreviewAction({ kind: "edit", target: "top" });
            focusControl(image.input);
          }}>
          <Icon name="trash" size={18} />
        </button>}
      </div>
      <p className={styles.muted} id={slot + "-upload-help"}>JPG, PNG или WebP до 8 МБ.</p>
      {warning === slot && <div id={slot + "-upload-error"}>
        <Feedback error="Выберите изображение в формате JPG, PNG или WebP размером до 8 МБ." />
        <button type="button" className={styles.textButton} onClick={() => {
          setWarning(undefined);
          focusControl(image.input);
        }}>Продолжить без этого файла</button>
      </div>}
    </>;
  }

  const status = result === "saved" ? (published ? "Оформление сохранено и обновлено на витрине." : "Оформление сохранено.")
    : result === "cancelled" ? "Изменения отменены."
    : result === "restored" ? "Прежние карточки и цвета в черновике. Для применения сохраните изменения."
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
          <section className={`${styles.panel} ${controls.templates}`} aria-labelledby="template-title">
            <div className={styles.panelHeading}>
              <h2 id="template-title" ref={templateTitle} tabIndex={-1}>Шаблоны витрины</h2>
              <p className={styles.muted}>Меняются только карточки, фон и акцент.</p>
              {!products.length && <p className={styles.muted}>Фото для примера. На витрине появятся только ваши товары.</p>}
            </div>
            <StyleGallery current={currentStyle} products={samples} onChoose={applyStyle} />
            {beforeTemplate && !sameStyle(currentStyle, beforeTemplate) && <button className={controls.undo} type="button"
              onClick={() => {
                applyStyle(beforeTemplate);
                setBeforeTemplate(undefined);
                focusControl(templateTitle);
              }}><Icon name="reset" size={16} /> Отменить выбор шаблона</button>}
          </section>
          <DesignSection id="catalog-layout-title" title="Карточки товаров" icon="design" summary={cardSummary}>
            <CardSettings presentation={presentation} update={changeLayout} />
          </DesignSection>
          <DesignColors hex={hex} background={background} accent={accent}
            onChange={colors => {
              clearMessages();
              setBeforeTemplate(previous => keepManualStyle(previous, colors));
              updateDraft(colors);
              setPreviewAction({ kind: "edit", target: "products" });
            }} />
          <DesignSection id="featured-title" title="Первые товары" icon="products" issue={missingProduct}
            summary={missingProduct ? "Уберите недоступный товар" : `Закреплено ${featured.length} из ${MAX_PINNED_PRODUCTS}`}>
            <FeaturedProducts products={products} ids={featured} onChange={ids => changeLayout({ featured: ids })} />
          </DesignSection>
          <DesignSection id="announcement-title" title="Объявление" icon="bell"
            summary={announcement.trim() || "Не показывается"}>
            <div className={styles.contentGroup}>
              <label className={styles.field} htmlFor="shop-announcement">Объявление над каталогом</label>
              <input className="control" id="shop-announcement" placeholder="Например, доставка в подарок" value={announcement}
                maxLength={MAX_ANNOUNCEMENT_LENGTH} aria-describedby="announcement-help"
                onChange={event => changeLayout({ announcement: event.target.value })} />
              <p id="announcement-help" className={styles.muted}>Оставьте пустым, чтобы скрыть. {announcement.length}/{MAX_ANNOUNCEMENT_LENGTH}</p>
            </div>
          </DesignSection>
          <DesignSection id="content-title" title="Обложка магазина" icon="layers" issue={warning === "cover"}
            summary={warning === "cover" ? "Проверьте файл обложки" : coverSummary}>
            <div className={styles.contentGroup}>
              <DesignChoice title="Вид обложки" value={coverMode} onChange={coverMode => changeLayout({ coverMode })} options={[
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
                    setPreviewAction({ kind: "edit", target: "top" });
                  }} />
              </label>
            </div>
          </DesignSection>
          <DesignSection id="logo-title" title="Логотип" icon="shop" issue={warning === "logo"}
            summary={warning === "logo" ? "Проверьте файл логотипа" : logo.src ? "Загружен" : "Нет логотипа"}>
            <div className={styles.logoSection}>
              {logo.src && <div className={styles.avatar}>
                <CatalogImage src={logo.src} alt="Загруженный логотип" sizes="48px" maxWidth={192} />
              </div>}
              <div className={styles.uploadTools}>{upload("logo")}</div>
            </div>
          </DesignSection>
        </fieldset>
      </form>
      <div className={styles.designSide}>
        <section id="appearance-preview" className={styles.preview} aria-labelledby="preview-title">
          <div className={controls.previewTools}>
            <h2 id="preview-title" className={styles.previewTitle}><Icon name="phone" size={20} /> Предпросмотр</h2>
            <div className={controls.previewLinks} role="group" aria-label="Перейти в предпросмотре">
              <button type="button" onClick={() => setPreviewAction({ kind: "navigate", target: "top" })}>В начало</button>
              <button type="button" onClick={() => setPreviewAction({ kind: "navigate", target: "products" })}>К товарам</button>
            </div>
          </div>
          {!products.length && <p className={styles.muted}>Показаны примеры. На витрине появятся только ваши товары.</p>}
          <div className={styles.previewDevice}>
            <span ref={pulse} className={styles.previewPulse} aria-hidden="true" data-accent-sample={accent} />
            <div className={styles.screen} tabIndex={0} role="region" aria-label="Прокручиваемая витрина">
              <Storefront key={products.length ? "shop" : "examples"} preview previewAction={previewAction}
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
          <div className={styles.saveActions} data-return={!!previous}>
            {result === "saved" && published ? <a ref={publicLink} className="primary-button"
              href={"/" + owner} target="_blank" rel="noopener">
              Открыть витрину <Icon name="external" size={16} />
            </a> : result === "saved" && afterSave ? <button type="button" ref={saveButton} className="primary-button" disabled={busy} onClick={afterSave}>
              К публикации <Icon name="right" size={18} />
            </button> : <button ref={saveButton} type="submit" form="appearance-form" className="primary-button"
              aria-label={saving ? "Сохраняем оформление" : "Сохранить оформление"} aria-disabled={busy || !canSave}
              aria-busy={saving}>{saving ? "Сохраняем…" : <>Сохранить<span className={controls.buttonSuffix}> оформление</span></>}</button>}
            {previous && <button type="button" className="secondary-button" disabled={busy}
              aria-label="Вернуть прежний вид в черновик" title="Вернуть в черновик предыдущие карточки, фон и акцент"
              onClick={() => {
                applyStyle(previous);
                setBeforeTemplate(undefined);
                setResult("restored");
                focusControl(saveButton);
              }}>Вернуть прежний вид</button>}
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
