import Image from "next/image";
import type { Product } from "../model/types";

interface Props {
  product: Product;
  as?: "div" | "span";
  className?: string;
  decorative?: boolean;
  loading?: "eager" | "lazy";
}

export function ProductPhoto({ product, as: Tag = "div", className = "", decorative = false, loading }: Props) {
  return (
    <Tag className={`product-photo ${className}`} style={{
      backgroundColor: product.image ? `var(--product-photo-background, ${product.tone})` : product.tone,
    }}>
      {product.image ? (
        <Image
          loading={loading}
          unoptimized={product.image.startsWith("/api/catalog/")}
          src={product.image}
          alt={decorative ? "" : product.title}
          fill
          sizes="(max-width: 600px) 50vw, 320px"
        />
      ) : <span aria-hidden="true">Фото товара</span>}
    </Tag>
  );
}
