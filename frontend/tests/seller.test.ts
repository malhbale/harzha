import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../src/entities/seller/store.ts";
import { authRequest, readOwner, sessionCookie } from "../src/entities/seller/auth.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
});
