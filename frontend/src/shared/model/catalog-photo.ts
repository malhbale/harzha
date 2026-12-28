// The browser and the server must agree on a small, finite set of renditions.
export const catalogPhotoWidths = [128, 192, 256, 384, 640, 960, 1280] as const;
export type CatalogPhotoWidth = (typeof catalogPhotoWidths)[number];

export function catalogPhotoSources(src: string, maxWidth: CatalogPhotoWidth = 1280): { src: string; srcSet?: string } {
  // Uploaded previews also include blob: URLs. Never route those or demo
  // assets through the authenticated catalogue handler.
  if (!/^\/api\/catalog\/[^/?#,\s]+$/.test(src)) return { src };
  const widths = catalogPhotoWidths.filter(width => width <= maxWidth);
  return {
    src: `${src}?w=${Math.min(384, maxWidth)}`,
    srcSet: widths.map(width => `${src}?w=${width} ${width}w`).join(", "),
  };
}
