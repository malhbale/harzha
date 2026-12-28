import { CatalogImage } from "@/shared/ui/catalog-image";

export function ShopLogo({ name, src }: { name: string; src?: string }) {
  return src ? <CatalogImage src={src} alt="" sizes="36px" maxWidth={192} />
    : <span>{name.slice(0, 2).toUpperCase()}</span>;
}
