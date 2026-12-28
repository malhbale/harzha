"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { CatalogImage } from "@/shared/ui/catalog-image";
import { Feedback } from "@/shared/ui/feedback";
import { Icon } from "@/shared/ui/icon";
import styles from "./inventory.module.css";

type GalleryPhoto = { url: string } | { id: number; file: File; replaces?: string };
export type PhotoChanges = { main?: File; gallery: GalleryPhoto[] };

const MAX_GALLERY = 4;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_BODY_BYTES = 17 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ACCEPT = IMAGE_TYPES.join(",");

function selectedFiles(photos: PhotoChanges) {
  return [
    ...(photos.main ? [photos.main] : []),
    ...photos.gallery.flatMap(photo => "file" in photo ? [photo.file] : []),
  ];
}

function photoError(photos: PhotoChanges) {
  if (photos.gallery.length > MAX_GALLERY) return "Можно добавить до четырёх дополнительных фото.";
  const files = selectedFiles(photos);
  if (files.some(file => !file.size || !(file.type ? IMAGE_TYPES.includes(file.type) : /\.(jpe?g|png|webp)$/i.test(file.name)))) {
    return "Выберите фото в формате JPG, PNG или WebP.";
  }
  if (files.some(file => file.size > MAX_FILE_BYTES)) return "Каждое фото должно весить не больше 8 МБ.";
  if (files.reduce((total, file) => total + file.size, 0) >= MAX_BODY_BYTES) {
    return "Размер всех новых фото вместе с данными товара должен быть не больше 17 МБ.";
  }
  return "";
}

export function appendProductPhotos(form: FormData, photos: PhotoChanges, previous: string[]) {
  form.delete("photo");
  form.delete("gallery");
  if (photos.main) form.set("photo", photos.main);
  const retained = new Set<string>();
  for (const photo of photos.gallery) {
    if ("url" in photo) {
      retained.add(photo.url);
    } else {
      form.append("gallery", photo.file);
      form.append("replaceGallery", photo.replaces ?? "");
      if (photo.replaces) retained.add(photo.replaces);
    }
  }
  for (const url of previous) {
    if (!retained.has(url)) form.append("removeGallery", url);
  }
}

function PhotoPreview({ source, alt, sizes }: { source?: File | string; alt: string; sizes: string }) {
  const [preview, setPreview] = useState<{ file: File; url: string }>();
  useEffect(() => {
    if (!source || typeof source === "string") return;
    const url = URL.createObjectURL(source);
    setPreview({ file: source, url });
    return () => URL.revokeObjectURL(url);
  }, [source]);
  const url = typeof source === "string" ? source : preview?.file === source ? preview?.url : undefined;

  return <div className={styles.photoPreview}>
    {url
      ? <CatalogImage src={url} alt={alt} fill sizes="(max-width: 640px) 90vw, 360px"
          catalogSizes={sizes} maxWidth={256} unoptimized />
      : <><Icon name="products" size={28} /><span>Фото товара</span></>}
  </div>;
}

export function ProductPhotos({ image, photos, setPhotos, missingMain }: {
  image?: string;
  photos: PhotoChanges;
  setPhotos: (photos: PhotoChanges) => void;
  missingMain: boolean;
}) {
  const [error, setError] = useState<{ slot: "main" | "gallery"; message: string }>();
  const sequence = useRef(0);
  const mainInput = useRef<HTMLInputElement>(null);
  const mainButton = useRef<HTMLButtonElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const galleryDetails = useRef<HTMLDetailsElement>(null);
  const replacementInput = useRef<HTMLInputElement>(null);
  const replaceIndex = useRef(0);
  const addButton = useRef<HTMLButtonElement>(null);
  const galleryList = useRef<HTMLUListElement>(null);
  const focusIndex = useRef<number | null>(null);

  useEffect(() => {
    if (!missingMain) return;
    mainButton.current?.focus({ preventScroll: true });
    mainButton.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [missingMain]);

  useEffect(() => {
    if (focusIndex.current === null) return;
    const next = galleryList.current?.children[focusIndex.current]?.querySelector("button");
    focusIndex.current = null;
    (next ?? addButton.current)?.focus();
  }, [photos.gallery]);

  function update(next: PhotoChanges, slot: "main" | "gallery") {
    const problem = photoError(next);
    setError(problem ? { slot, message: problem } : undefined);
    if (!problem) setPhotos(next);
    return !problem;
  }

  function pickMain(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) update({ ...photos, main: file }, "main");
  }

  function pickGallery(event: ChangeEvent<HTMLInputElement>, replace?: number) {
    const selection = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!selection.length) return;
    if (galleryDetails.current) galleryDetails.current.open = true;
    const gallery = [...photos.gallery];
    if (replace === undefined) {
      focusIndex.current = gallery.length;
      gallery.push(...selection.map(file => ({ id: sequence.current++, file })));
    } else {
      const previous = gallery[replace];
      if (!previous) return;
      focusIndex.current = replace;
      gallery[replace] = {
        id: sequence.current++,
        file: selection[0],
        replaces: "url" in previous ? previous.url : previous.replaces,
      };
    }
    if (!update({ ...photos, gallery }, "gallery")) focusIndex.current = null;
  }

  const mainError = error?.slot === "main" ? error.message : missingMain ? "Добавьте основное фото товара." : undefined;
  const mainPhoto = photos.main ?? image;

  return <section className={styles.photoSection} aria-labelledby="product-photos-title">
    <h3 id="product-photos-title">Основное фото</h3>
    <div className={styles.mainPhoto} data-ready={!!mainPhoto}>
      {mainPhoto && <PhotoPreview source={mainPhoto} alt="Основное фото товара" sizes="4.5rem" />}
      <input ref={mainInput} type="file" name="photo" accept={ACCEPT} hidden onChange={pickMain} />
      <div className={styles.mainPhotoActions}>
        <button type="button" ref={mainButton} className={mainPhoto ? "option" : styles.upload} onClick={() => mainInput.current?.click()}
          aria-invalid={!!mainError || undefined} aria-describedby={mainError ? "main-photo-error" : undefined}>
          <Icon name="upload" size={20} /> {mainPhoto ? "Заменить основное фото" : "Загрузить основное фото"}
        </button>
        {!mainPhoto && <p className={styles.hint}>JPG, PNG или WebP до 8 МБ.</p>}
        {photos.main && <button type="button" className={styles.back} onClick={() => {
          update({ ...photos, main: undefined }, "main");
          mainButton.current?.focus();
        }}>
          {image ? "Отменить замену" : "Убрать фото"}
        </button>}
      </div>
    </div>
    {mainError && <div id="main-photo-error" className={styles.photoError}><Feedback error={mainError} /></div>}

    <details ref={galleryDetails} className={styles.disclosure}>
      <summary className={styles.disclosureLabel}>
        <span>Дополнительные фото {photos.gallery.length > 0 && <small>{photos.gallery.length} из {MAX_GALLERY}</small>}</span>
        <Icon name="down" size={18} />
      </summary>
      <div className={styles.galleryBody}>
        <p className={styles.hint}>До четырёх фото. Вместе с основным фото и данными товара до 17 МБ.</p>
        {photos.gallery.length > 0 && <ul className={styles.gallery} ref={galleryList}>
          {photos.gallery.map((photo, index) => <li key={"url" in photo ? photo.url : photo.id}>
            <PhotoPreview source={"url" in photo ? photo.url : photo.file} alt={`Дополнительное фото ${index + 1}`} sizes="6.5rem" />
            <div className={styles.galleryActions}>
              <button type="button" className="icon-button" aria-label={`Заменить дополнительное фото ${index + 1}`} title="Заменить фото"
                onClick={() => { replaceIndex.current = index; replacementInput.current?.click(); }}>
                <Icon name="upload" size={18} />
              </button>
              <button type="button" className={`icon-button ${styles.danger}`} aria-label={`Убрать дополнительное фото ${index + 1}`} title="Убрать фото"
                onClick={() => {
                  focusIndex.current = Math.min(index, photos.gallery.length - 2);
                  update({ ...photos, gallery: photos.gallery.filter((_, position) => position !== index) }, "gallery");
                }}>
                <Icon name="trash" size={18} />
              </button>
            </div>
          </li>)}
        </ul>}
        <input ref={galleryInput} type="file" name="gallery" multiple accept={ACCEPT} hidden onChange={event => pickGallery(event)} />
        <input ref={replacementInput} type="file" accept={ACCEPT} hidden onChange={event => pickGallery(event, replaceIndex.current)} />
        {photos.gallery.length < MAX_GALLERY && <button ref={addButton} type="button" className="option" onClick={() => galleryInput.current?.click()}>
          <Icon name="plus" size={18} /> Добавить фото
        </button>}
        <Feedback error={error?.slot === "gallery" ? error.message : undefined} />
      </div>
    </details>
  </section>;
}
