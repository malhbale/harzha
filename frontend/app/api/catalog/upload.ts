import sharp from "sharp";

const sizes = {
  photo: [1400, 1600],
  cover: [2000, 1600],
  logo: [600, 600],
} as const;

export async function readImage(form: FormData, field: keyof typeof sizes) {
  const file = form.get(field);
  if (file === null || (file instanceof File && !file.name && !file.size)) return;
  if (!(file instanceof File)) return "Выберите JPG, PNG или WebP.";
  if (file.size > 8 * 1024 * 1024) return "Максимальный размер фото — 8 МБ.";
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40000000 });
    const { format } = await source.metadata();
    if (!["jpeg", "png", "webp"].includes(format)) return "Выберите JPG, PNG или WebP.";
    const [width, height] = sizes[field];
    return await source.rotate().resize(width, height, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 }).toBuffer();
  } catch {
    return "Не удалось открыть фото. Выберите JPG, PNG или WebP.";
  }
}
