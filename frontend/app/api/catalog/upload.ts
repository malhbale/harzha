import sharp from "sharp";

const megabyte = 1024 * 1024;
const maxFileBytes = 8 * megabyte;
const maxUploadBytes = 17 * megabyte;
const maxRequestBytes = maxUploadBytes + megabyte;
const uploadLimitMessage = "Общий размер фото не должен превышать 17 МБ.";

const sizes = {
  photo: [1400, 1600],
  cover: [2000, 1600],
  logo: [600, 600],
} as const;

export async function readCatalogForm(request: Request) {
  if (Number(request.headers.get("content-length")) > maxRequestBytes) return uploadLimitMessage;
  if (!request.body) return "Не удалось прочитать данные формы.";

  // Bound multipart overhead as well as file bytes, including requests without Content-Length.
  let bytes = 0;
  let oversized = false;
  const body = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > maxRequestBytes) {
        oversized = true;
        controller.error(new Error(uploadLimitMessage));
      } else {
        controller.enqueue(chunk);
      }
    },
  }), { preventCancel: true });

  try {
    const form = await new Response(body, {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
    let uploadBytes = 0;
    for (const value of form.values()) {
      if (value instanceof File) uploadBytes += value.size;
    }
    return uploadBytes > maxUploadBytes ? uploadLimitMessage : form;
  } catch {
    return oversized ? uploadLimitMessage : "Не удалось прочитать данные формы.";
  }
}

function emptyUpload(value: FormDataEntryValue) {
  return value instanceof File && !value.name && !value.size;
}

async function convertImage(file: FormDataEntryValue, [width, height]: readonly [number, number]) {
  if (!(file instanceof File)) return "Выберите JPG, PNG или WebP.";
  if (file.size > maxFileBytes) return "Максимальный размер фото — 8 МБ.";
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40000000 });
    const { format } = await source.metadata();
    if (!["jpeg", "png", "webp"].includes(format)) return "Выберите JPG, PNG или WebP.";
    return await source.rotate().resize(width, height, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 }).toBuffer();
  } catch {
    return "Не удалось открыть фото. Выберите JPG, PNG или WebP.";
  }
}

export async function readImage(form: FormData, field: keyof typeof sizes) {
  const file = form.get(field);
  if (file === null || emptyUpload(file)) return;
  return convertImage(file, sizes[field]);
}

export async function readGallery(form: FormData) {
  const files = form.getAll("gallery").filter(file => !emptyUpload(file));
  if (files.length > 4) return "Добавьте не более четырёх дополнительных фото.";
  const images: Uint8Array[] = [];
  for (const file of files) {
    const image = await convertImage(file, sizes.photo);
    if (typeof image === "string") return image;
    images.push(image);
  }
  return images;
}
