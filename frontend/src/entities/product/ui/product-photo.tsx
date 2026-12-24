import Image from "next/image";
import type { Product } from "../model/types";

export function ProductPhoto({ product, className = "", decorative = false }: { product: Product; className?: string; decorative?: boolean }) {
  return (
    <div className={`product-photo ${className}`} style={{ backgroundColor: product.tone }}>
      {product.image ? (
        <Image unoptimized={product.image.startsWith("/api/catalog/")} src={product.image} alt={decorative ? "" : product.title} fill sizes="(max-width: 600px) 50vw, 320px" />
      ) : <span aria-hidden="true">Фото товара</span>}
    </div>
  );
}
