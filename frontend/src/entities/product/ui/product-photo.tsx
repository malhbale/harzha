import type { CatalogPhotoWidth } from "@/shared/model/catalog-photo";
import { CatalogImage } from "@/shared/ui/catalog-image";
import type { Product } from "../model/types";

interface Props {
  product: Product;
  as?: "div" | "span";
  className?: string;
  decorative?: boolean;
  loading?: "eager" | "lazy";
  sizes?: string;
  catalogSizes?: string;
  maxWidth?: CatalogPhotoWidth;
  original?: boolean;
  fetchPriority?: "auto" | "high" | "low";
}

export function ProductPhoto({
  product, as: Tag = "div", className = "", decorative = false, loading,
  sizes = "(max-width: 600px) 50vw, 320px", catalogSizes, maxWidth = 256, original, fetchPriority,
}: Props) {
  return (
    <Tag className={`product-photo ${className}`} style={{
      backgroundColor: product.image ? `var(--product-photo-background, ${product.tone})` : product.tone,
    }}>
      {product.image ? (
        <CatalogImage
          loading={loading}
          fetchPriority={fetchPriority}
          unoptimized={product.image.startsWith("/api/catalog/")}
          src={product.image}
          alt={decorative ? "" : product.title}
          fill
          sizes={sizes}
          catalogSizes={catalogSizes}
          maxWidth={maxWidth}
          original={original}
        />
      ) : <span aria-hidden="true">Фото товара</span>}
    </Tag>
  );
}
