import { currentShop, store } from "@/entities/seller";

export async function GET(_:Request,{params}:{params:Promise<{photo:string}>}){
  const bytes=store().catalog.photo((await params).photo,await currentShop());
  if(!bytes) return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
  return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"image/webp","Cache-Control":"private, no-store"}});
}
