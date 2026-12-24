import { revalidatePath } from "next/cache";
import { currentShop, store } from "@/entities/seller";
import { readImage } from "./upload";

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
  if(Number(request.headers.get("content-length"))>17*1024*1024) return fail("Максимальный размер каждого фото — 8 МБ.");
  const form=await request.formData().catch(()=>null);
  if(!form) return fail("Не удалось прочитать данные формы.");
  const catalog=store().catalog;
  const on=form.get("on")==="true";
  let error;
  switch(form.get("action")){
    case "publish": error=catalog.publish(owner,on); break;
    case "archive": error=catalog.archive(owner,String(form.get("id")),on); break;
    case "delete": error=catalog.deleteArchived(owner,String(form.get("id"))); break;
    case "appearance": {
      const cover=await readImage(form,"cover");
      if(typeof cover==="string") return fail(cover);
      const logo=await readImage(form,"logo");
      if(typeof logo==="string") return fail(logo);
      error=catalog.saveAppearance(owner,String(form.get("background")),{
        cover:cover ?? (form.get("removeCover")==="true" ? null : undefined),
        logo:logo ?? (form.get("removeLogo")==="true" ? null : undefined),
      },form.has("headline") ? String(form.get("headline")) : undefined);
      break;
    }
    case "save": {
      const photo=await readImage(form,"photo");
      if(typeof photo==="string") return fail(photo);
      error=catalog.save(owner,form,photo);
      break;
    }
    default:return fail("Неизвестное действие.");
  }
  if(error) return fail(error);
  revalidatePath("/dashboard");
  revalidatePath("/"+owner);
  return Response.json({items:catalog.list(owner,true),published:catalog.published(owner),appearance:catalog.appearance(owner)});
}
