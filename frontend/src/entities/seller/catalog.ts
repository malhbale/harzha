import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Product } from "@/shared/model/product";

export type Listing = Product & { archived:boolean };

export function catalog(db:DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS published_shops(owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS listings(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
      item TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
      photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS by_owner ON listings(owner,archived);
  `);
  function published(owner:string) {
    return !!db.prepare("SELECT 1 FROM published_shops WHERE owner=?").get(owner);
  }
  function list(owner:string, includeArchived=false):Listing[] {
    return db.prepare("SELECT item,archived FROM listings WHERE owner=? AND (archived=0 OR ?=1) ORDER BY rowid DESC")
      .all(owner,Number(includeArchived)).map(row=>({...JSON.parse(String(row.item)),archived:!!row.archived}));
  }
  function save(owner:string,form:FormData,photo?:Uint8Array) {
    const field=(key:string)=>String(form.get(key)??"").trim();
    const id=field("id");
    const previous=id ? db.prepare("SELECT item FROM listings WHERE owner=? AND id=?").get(owner,id) : null;
    if(id && !previous) return "Товар не найден.";
    const old:Product|undefined=previous && JSON.parse(String(previous.item));
    if(!photo && !old) return "Добавьте фото товара.";
    const title=field("title"),category=field("category"),description=field("description");
    if(!title || title.length>100 || !category || category.length>48 || category.toLowerCase()==="все" || description.length>1500)
      return "Проверьте название, категорию и описание. Категория «Все» зарезервирована.";
    const price=field("price").replace(",",".");
    const priceKopecks=Math.round(Number(price)*100);
    if(!/^\d{1,8}(\.\d{1,2})?$/.test(price) || priceKopecks<1) return "Укажите цену в рублях, например 2500.";
    const colors=form.getAll("color"), sizes=form.getAll("size");
    const stock=new Set(form.getAll("stock"));
    if(!colors.length || colors.length>100 || sizes.length!==colors.length) return "Нужно от 1 до 100 вариантов.";
    const seen=new Set<string>();
    const variants=[];
    for(const [i,value] of colors.entries()){
      const color=String(value).trim(),size=String(sizes[i]).trim();
      const key=JSON.stringify([color,size]).toLowerCase();
      if(!color || !size || color.length>40 || size.length>24 || size.toLowerCase()==="все" || seen.has(key))
        return "Проверьте цвета и размеры. Варианты не должны повторяться.";
      seen.add(key);
      const match=old?.variants.find(v=>v.color.toLowerCase()===color.toLowerCase() && v.size.toLowerCase()===size.toLowerCase());
      variants.push({color,size,inStock:stock.has(String(i)),id:match?.id??randomUUID()});
    }
    const photoId=randomUUID();
    const item:Product={id:id||randomUUID(),title,category,description,priceKopecks,variants,
      tone:"#eae7df",sku:old?.sku??randomUUID().slice(0,8),image:photo?"/api/catalog/"+photoId:old?.image};
    const json=JSON.stringify(item);
    if(!id) db.prepare("INSERT INTO listings(id,owner,item,photoId,photo) VALUES(?,?,?,?,?)").run(item.id,owner,json,photoId,photo!);
    else if(photo) db.prepare("UPDATE listings SET item=?,photoId=?,photo=? WHERE owner=? AND id=?").run(json,photoId,photo,owner,id);
    else db.prepare("UPDATE listings SET item=? WHERE owner=? AND id=?").run(json,owner,id);
  }
  return {list,published,save,
    publish(owner:string,on:boolean){
      if(on && !list(owner).length) return "Сначала добавьте товар.";
      db.prepare(on?"INSERT OR IGNORE INTO published_shops VALUES(?)":"DELETE FROM published_shops WHERE owner=?").run(owner);
    },
    archive(owner:string,id:string,on:boolean){
      if(!db.prepare("UPDATE listings SET archived=? WHERE owner=? AND id=?").run(Number(on),owner,id).changes) return "Товар не найден.";
      if(on && !list(owner).length) db.prepare("DELETE FROM published_shops WHERE owner=?").run(owner);
    },
    photo(id:string,viewer?:string){
      return db.prepare(`SELECT photo FROM listings WHERE photoId=? AND
        (owner=? OR (archived=0 AND owner IN (SELECT owner FROM published_shops)))`).get(id,viewer??"")?.photo as Uint8Array|undefined;
    }
  };
}
