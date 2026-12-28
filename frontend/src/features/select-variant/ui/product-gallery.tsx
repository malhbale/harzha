import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { ProductPhoto, type Product } from "@/entities/product";
import { CatalogImage } from "@/shared/ui/catalog-image";
import { Icon } from "@/shared/ui/icon";
import styles from "./variant-picker.module.css";

// The gallery shares the sheet with the product summary once the picker reaches 28rem.
const galleryPhotoSizes = "(width < calc(28rem + 32px)) calc(min(100vw, 640px) - 32px), "
  + "(width < 660px) calc((min(100vw, 640px) - 52px) * 5 / 9), 318px";

export function ProductGallery({ product }: { product: Product }) {
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const photos = [product.image, ...(product.gallery ?? [])].filter((src): src is string => !!src);
  const photo = photos[index];
  const label = photos.length > 1 ? `Фото ${index + 1} из ${photos.length}` : "Фото товара";

  function move(step: number) {
    setIndex(current => (current + step + photos.length) % photos.length);
  }

  return <div className={styles.gallery}>
    {photo ? <button className={styles.zoomTrigger} ref={trigger} type="button" aria-label="Увеличить фото"
      aria-haspopup="dialog" onClick={() => setZoomed(true)}>
      <ProductPhoto product={{ ...product, image: photo }} as="span" className={styles.photo} loading="eager"
        sizes="(min-width: 672px) 320px, (min-width: 520px) 300px, calc(100vw - 32px)"
        catalogSizes={galleryPhotoSizes} maxWidth={1280} decorative />
      <span className={styles.zoomIcon}><Icon name="zoom" size={20} /></span>
    </button> : <ProductPhoto product={product} className={styles.photo} />}
    {photos.length > 1 && <div role="group" aria-label="Фотографии товара" className={styles.thumbs}>
      {photos.map((src, position) => <button key={`${src}-${position}`} type="button" aria-pressed={position === index}
        onClick={() => setIndex(position)} aria-label={`Фото ${position + 1} из ${photos.length}`}>
        <CatalogImage src={src} width={52} height={52} alt="" sizes="42px" maxWidth={192} />
      </button>)}
    </div>}
    {zoomed && photo && <PhotoViewer photo={photo} title={product.title} label={label} multiple={photos.length > 1}
      move={move} close={() => setZoomed(false)} restoreFocus={() => trigger.current?.focus({ preventScroll: true })} />}
  </div>;
}

function PhotoViewer({ photo, title, label, multiple, move, close, restoreFocus }: {
  photo: string;
  title: string;
  label: string;
  multiple: boolean;
  move: (step: number) => void;
  close: () => void;
  restoreFocus: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const restore = useRef(restoreFocus);

  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    closeButton.current?.focus({ preventScroll: true });
    const returnFocus = restore.current;
    return () => { node?.close(); returnFocus(); };
  }, []);

  return <dialog className={styles.photoDialog} ref={dialog} aria-label={`Фотографии: ${title}`}
    onCancel={event => { event.stopPropagation(); event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}
    onKeyDown={event => {
      if (!multiple || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }}>
    <div className={styles.viewer}>
      <div className={styles.viewerHead}>
        <p aria-live="polite">{label}</p>
        <button ref={closeButton} className="icon-button" type="button" aria-label="Закрыть фото" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <div className={styles.viewerImage}>
        <Image src={photo} alt={title} fill sizes="(min-width: 860px) 808px, 94vw" loading="eager"
          unoptimized={photo.startsWith("/api/catalog/")} />
      </div>
      {multiple && <div className={styles.viewerNav}>
        <button className="secondary-button" type="button" onClick={() => move(-1)} aria-label="Предыдущее фото"><Icon name="left" /></button>
        <button className="secondary-button" type="button" onClick={() => move(1)} aria-label="Следующее фото"><Icon name="right" /></button>
      </div>}
    </div>
  </dialog>;
}
