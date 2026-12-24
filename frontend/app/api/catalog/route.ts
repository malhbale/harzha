import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { currentShop, store } from "@/entities/seller";

const fail=(error:string,status=400)=>Response.json({error},{status});
export async function POST(request:Request){
  // Next.js can normalize 127.0.0.1 to localhost in request.url.
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const expectedOrigin = process.env.NODE_ENV === "development" && host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
    ? url.protocol + "//" + host
    : process.env.PUBLIC_ORIGIN ?? url.origin;
  if(request.headers.get("origin")!==expectedOrigin || request.headers.get("x-harzha")!=="catalog") return fail("Запрос отклонён.",403);
  const owner=await currentShop();
  if(!owner) return fail("Сессия истекла. Войдите снова.",401);
  if(Number(request.headers.get("content-length"))>9*1024*1024) return fail("Максимальный размер фото — 8 МБ.");
  const form=await request.formData();
  const catalog=store().catalog;
  const on=form.get("on")==="true";
  let error;
  switch(form.get("action")){
    case "publish": error=catalog.publish(owner,on); break;
    case "archive": error=catalog.archive(owner,String(form.get("id")),on); break;
    case "save": {
      const file=form.get("photo");
      let photo;
      if(file instanceof File && file.size){
        if(file.size>8*1024*1024) return fail("Максимальный размер фото — 8 МБ.");
        try{
          const source=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:40000000});
          const {format}=await source.metadata();
          if(!["jpeg","png","webp"].includes(format)) return fail("Выберите JPG, PNG или WebP.");
          photo=await source.rotate().resize(1400,1600,{fit:"inside",withoutEnlargement:true}).webp({quality:86}).toBuffer();
        }catch{return fail("Не удалось открыть фото. Выберите JPG, PNG или WebP.");}
      }
      error=catalog.save(owner,form,photo);
      break;
    }
    default:return fail("Неизвестное действие.");
  }
  if(error) return fail(error);
  revalidatePath("/dashboard");
  revalidatePath("/"+owner);
  return Response.json({items:catalog.list(owner,true),published:catalog.published(owner)});
}
