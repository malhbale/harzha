import Image from "next/image";
import type { Product } from "../model/types";

interface Props {
  product: Product;
  className?: string;
  decorative?: boolean;
  closeUp?: boolean;
  loading?: "eager" | "lazy";
}

export function ProductPhoto({ product, className = "", decorative = false, closeUp = false, loading }: Props) {
  const focus = product.id === "trousers" ? "5%" : product.id === "top" ? "34%" : "18%";
  return (
    <div className={`product-photo ${className}`} style={{ backgroundColor: product.tone }}>
      {product.image ? (
        <Image
          loading={loading}
          unoptimized={product.image.startsWith("/api/catalog/")}
          src={product.image}
          alt={decorative ? "" : closeUp ? `${product.title} — детали` : product.title}
          fill
          sizes={closeUp ? "600px" : "(max-width: 600px) 50vw, 320px"}
          style={closeUp ? { scale: "2.15", transformOrigin: `50% ${focus}` } : undefined}
        />
      ) : <span aria-hidden="true">Фото товара</span>}
    </div>
  );
}
