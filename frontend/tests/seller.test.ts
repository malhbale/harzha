import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/entities/seller/store.ts";
import { authRequest, readOwner, sessionCookie } from "../src/entities/seller/auth.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { readImage } from "../app/api/catalog/upload.ts";

const ownerId = "9a27da15-99f6-4f90-b2d9-bc965d972bad";

test("Go authentication forwards one cookie, validates identity and never caches requests",async t=>{
  const token="a".repeat(64);
  const calls:Request[]=[];
  t.mock.method(globalThis,"fetch",async (url:string, init:RequestInit)=>{
    calls.push(new Request(url,init));
    return Response.json({name:"mila.store",ownerId},{headers:{"set-cookie":"harzha_session="+token+"; Path=/; Secure; HttpOnly"}});
  });
  const result=await authRequest("login",undefined,{name:"mila.store",password:"testing only"});
  const session=sessionCookie(result.headers);
  assert.ok(session?.secure && session.httpOnly);
  assert.equal(session.value,token);
  assert.deepEqual(readOwner(await result.json()),{name:"mila.store",ownerId});
  assert.equal(readOwner({name:"mila.store"}),undefined);
  assert.equal(sessionCookie(new Headers({"set-cookie":"harzha_session=bad"})),undefined);
  await authRequest("me",token);
  await authRequest("logout",token);
  await authRequest("register","bad; extra=1",{name:"mila.store",password:"testing only"});
  assert.deepEqual(calls.map(r=>new URL(r.url).pathname),["login","me","logout","register"].map(action=>"/api/v1/auth/"+action));
  assert.equal(calls[0].headers.get("x-harzha"),"auth");
  assert.equal(calls[1].method,"GET");
  assert.equal(calls[1].headers.get("cookie"),"harzha_session="+token);
  assert.equal(calls[1].cache,"no-store");
  assert.equal(calls[2].method,"POST");
  assert.deepEqual(await calls[2].json(),{});
  assert.equal(calls[3].headers.has("cookie"),false);
});

test("existing catalogs require the original Go UUID or explicit migration", t=>{
  const dir=mkdtempSync(join(tmpdir(),"harzha-catalog-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,"sellers.sqlite");
  const legacy=new DatabaseSync(path);
  legacy.exec("CREATE TABLE sellers(name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL); INSERT INTO sellers VALUES ('legacy','salt',X'12');");
  legacy.close();
  const db=openStore(path);
  try {
    assert.equal(db.needsMigration("legacy"),true);
    assert.equal(db.ensureOwner("legacy",ownerId),false);
    assert.equal(db.ensureOwner("fresh",ownerId),true);
    assert.equal(db.ensureOwner("fresh",ownerId),true);
    assert.equal(db.ensureOwner("fresh","different"),false);
    assert.equal(db.ensureOwner("second",ownerId),false);
    assert.equal(db.hasSeller("second"),false);
  } finally {db.close();}
});

test("catalog protects private photos and rejects edits by another seller",async t=>{
  const db=openStore(":memory:");
  t.after(()=>db.close());
  for(const name of ["shop_one","shop_two"]) {
    assert.ok(db.ensureOwner(name,"id_"+name));
  }
  const catalog=db.catalog;
  const data=new FormData();
  for(const [key,value] of Object.entries({title:"Лён",category:"Рубашки",price:"4200,50",color:"Белый",size:"S",stock:"0"})){
    data.set(key,value);
  }
  assert.equal(catalog.save("shop_one",data,new Uint8Array([1,2])),undefined);
  const [item]=catalog.list("shop_one");
  assert.ok(catalog.deleteArchived("shop_one",item.id));
  assert.equal(item.priceKopecks,420050);
  const photo=item.image!.split("/").at(-1)!;
  assert.ok(catalog.photo(photo,"shop_one"));
  assert.equal(catalog.photo(photo,"shop_two"),undefined);
  data.set("id",item.id);
  data.delete("stock");
  assert.ok(catalog.save("shop_two",data));
  assert.ok(catalog.archive("shop_two",item.id,true));
  assert.equal(catalog.list("shop_one")[0].variants[0].inStock,true);
  assert.equal(catalog.save("shop_one",data),undefined);
  assert.equal(catalog.list("shop_one")[0].variants[0].id,item.variants[0].id);
  assert.equal(catalog.list("shop_one")[0].variants[0].inStock,false);
  data.append("color","белый");
  data.append("size","s");
  assert.ok(catalog.save("shop_one",data));
  catalog.publish("shop_one",true);
  assert.ok(catalog.photo(photo));
  catalog.archive("shop_one",item.id,true);
  assert.equal(catalog.published("shop_one"),false);
  assert.equal(catalog.photo(photo),undefined);
  assert.equal(catalog.list("shop_one").length,0);
  assert.equal(catalog.list("shop_one",true).length,1);
  assert.ok(catalog.deleteArchived("shop_two",item.id));
  assert.equal(catalog.deleteArchived("shop_one",item.id),undefined);
  assert.equal(catalog.list("shop_one",true).length,0);
  assert.equal(catalog.photo(photo,"shop_one"),undefined);
});

test("shop design follows publication, preserves omitted photos and revokes replaced URLs", t=>{
  const db=openStore(":memory:");
  t.after(()=>db.close());
  const {catalog}=db;
  const owner="shop_one";
  db.ensureOwner(owner,"id_one");
  db.ensureOwner("shop_two","id_two");
  assert.deepEqual(catalog.appearance(owner),{background:"#191b18"});
  const cover=new Uint8Array([1]),logo=new Uint8Array([2]);
  assert.equal(catalog.saveAppearance(owner,"#aabbcc",{cover,logo}),undefined);
  const original=catalog.appearance(owner);
  assert.equal(original.background,"#aabbcc");
  assert.deepEqual(catalog.appearance("shop_two"),{background:"#191b18"});
  const coverId=original.cover!.split("/").at(-1)!;
  const logoId=original.logo!.split("/").at(-1)!;
  assert.deepEqual(catalog.photo(coverId,owner),cover);
  assert.deepEqual(catalog.photo(logoId,owner),logo);
  assert.equal(catalog.photo(coverId),undefined);
  assert.equal(catalog.photo(logoId,"shop_two"),undefined);
  for(const color of ["#fff","transparent","#ffffff; background:none","123456",""]){
    assert.ok(catalog.saveAppearance(owner,color,{cover:null,logo:null}));
  }
  assert.deepEqual(catalog.appearance(owner),original);
  const data=new FormData();
  for(const [key,value] of Object.entries({title:"Лён",category:"Рубашки",price:"4200",color:"Белый",size:"S"})){
    data.set(key,value);
  }
  assert.equal(catalog.save(owner,data,new Uint8Array([3])),undefined);
  assert.equal(catalog.publish(owner,true),undefined);
  assert.deepEqual(catalog.photo(coverId),cover);
  assert.deepEqual(catalog.photo(logoId,"shop_two"),logo);
  assert.equal(catalog.saveAppearance(owner,"#F7F6F2",{cover:logo}),undefined);
  const updated=catalog.appearance(owner);
  assert.notEqual(updated.cover,original.cover);
  assert.equal(updated.logo,original.logo);
  assert.equal(catalog.photo(coverId,owner),undefined);
  assert.equal(catalog.saveAppearance(owner,"#112233",{logo:null}),undefined);
  assert.deepEqual(catalog.appearance(owner),{background:"#112233",cover:updated.cover});
  assert.equal(catalog.photo(logoId,owner),undefined);
  assert.ok(catalog.saveAppearance(owner,"#ffffff",{cover:null},"a".repeat(41)));
  assert.equal(catalog.saveAppearance(owner,"#112233",{},"  Тихое лето "),undefined);
  assert.equal(catalog.appearance(owner).headline,"Тихое лето");
  assert.equal(catalog.appearance("shop_two").headline,undefined);
  assert.equal(catalog.appearance(owner).cover,updated.cover);
  const newId=updated.cover!.split("/").at(-1)!;
  assert.deepEqual(catalog.photo(newId),logo);
  catalog.publish(owner,false);
  assert.equal(catalog.photo(newId),undefined);
  assert.deepEqual(catalog.photo(newId,owner),logo);
});

test("catalog uploads validate content and convert transparent logo to WebP",async ()=>{
  const form=new FormData();
  assert.equal(await readImage(form,"cover"),undefined);
  form.set("cover",new File(["invalid"],"cover.jpg",{type:"image/jpeg"}));
  assert.equal(typeof await readImage(form,"cover"),"string");
  form.set("cover",new File([new Uint8Array(8*1024*1024+1)],"big.jpg"));
  assert.match(String(await readImage(form,"cover")),/8 МБ/);
  const png=await sharp({create:{width:800,height:400,channels:4,background:"#00000000"}}).png().toBuffer();
  form.set("logo",new File([new Uint8Array(png)],"logo.png"));
  const result=await readImage(form,"logo");
  assert.ok(Buffer.isBuffer(result));
  const {format,width,height,hasAlpha}=await sharp(result).metadata();
  assert.deepEqual({format,width,height,hasAlpha},{format:"webp",width:600,height:300,hasAlpha:true});
});
