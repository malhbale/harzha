import Image, { type ImageProps } from "next/image";
import { catalogPhotoSources, type CatalogPhotoWidth } from "@/shared/model/catalog-photo";

type Props = Pick<ImageProps, "alt" | "className" | "fill" | "width" | "height" | "loading" | "fetchPriority" | "unoptimized"> & {
  src: string;
  sizes: string;
  catalogSizes?: string;
  maxWidth: CatalogPhotoWidth;
  original?: boolean;
};

const fillStyle = { position: "absolute", inset: 0, width: "100%", height: "100%" } as const;

export function CatalogImage({
  src, sizes, catalogSizes = sizes, maxWidth, original, unoptimized, ...props
}: Props) {
  const { fill, loading, fetchPriority, ...image } = props;
  const sources = original ? undefined : catalogPhotoSources(src, maxWidth);

  if (sources?.srcSet) {
    const mode = loading ?? "lazy";
    return <img {...image} style={fill ? fillStyle : undefined} decoding="async" loading={mode}
      fetchPriority={fetchPriority} sizes={mode === "lazy" ? `auto, ${catalogSizes}` : catalogSizes}
      srcSet={sources.srcSet} src={sources.src} />;
  }

  if (fill || (image.width && image.height)) {
    return <Image {...image} fill={fill} loading={loading} fetchPriority={fetchPriority}
      sizes={fill ? sizes : undefined} src={src} unoptimized={unoptimized} />;
  }

  return <img {...image} src={src} />;
}
