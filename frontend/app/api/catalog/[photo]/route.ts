import { currentShop, store } from "@/entities/seller";
import { createPhotoHandler } from "./serve";

const serve = createPhotoHandler({ currentShop, catalog: () => store().catalog });

async function photo(request: Request, { params }: { params: Promise<{ photo: string }> }) {
  return serve(request, (await params).photo);
}

export { photo as GET, photo as HEAD };
