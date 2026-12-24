import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Appearance } from "@/shared/model/appearance";
import type { Product } from "@/shared/model/product";

export type Listing = Product & { archived:boolean };
// An omitted image is retained, null explicitly removes it.
type ImageChanges = Partial<Record<"cover" | "logo", Uint8Array | null>>;

export function catalog(db:DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS published_shops(owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS shop_appearance(
      owner TEXT PRIMARY KEY REFERENCES sellers(name) ON DELETE CASCADE,
      background TEXT NOT NULL, headline TEXT
    );
    CREATE TABLE IF NOT EXISTS shop_images(
      owner TEXT NOT NULL REFERENCES shop_appearance(owner) ON DELETE CASCADE,
      slot TEXT NOT NULL CHECK(slot IN ('cover','logo')),
      photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL,
      PRIMARY KEY(owner,slot)
    );
    CREATE TABLE IF NOT EXISTS listings(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sellers(name) ON DELETE CASCADE,
      item TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
      photoId TEXT UNIQUE NOT NULL, photo BLOB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS by_owner ON listings(owner,archived);
  `);
  if (!db.prepare("PRAGMA table_info(shop_appearance)").all().some(column => column.name === "headline")) {
    db.exec("ALTER TABLE shop_appearance ADD COLUMN headline TEXT");
  }
  function published(owner:string) {
    return !!db.prepare("SELECT 1 FROM published_shops WHERE owner=?").get(owner);
  }
  function appearance(owner:string):Appearance {
    const rows=db.prepare(`SELECT background,headline,slot,photoId FROM shop_appearance
      LEFT JOIN shop_images USING(owner) WHERE owner=?`).all(owner);
    const result:Appearance={background:String(rows[0]?.background ?? "#191b18")};
    if (typeof rows[0]?.headline === "string") result.headline = rows[0].headline;
    for(const {slot,photoId} of rows){
      if(slot==="cover" || slot==="logo") result[slot]="/api/catalog/"+photoId;
    }
    return result;
  }
  function saveAppearance(owner:string,background:string,images:ImageChanges,headline?:string) {
    if (headline !== undefined && headline.length > 40) return "Заголовок обложки не должен превышать 40 символов.";
    if(!/^#[0-9a-f]{6}$/i.test(background)) return "Укажите цвет фона в формате #RRGGBB.";
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`INSERT INTO shop_appearance(owner,background) VALUES(?,?)
        ON CONFLICT(owner) DO UPDATE SET background=excluded.background`).run(owner,background);
      if (headline !== undefined) {
        db.prepare("UPDATE shop_appearance SET headline=? WHERE owner=?").run(headline.trim(), owner);
      }
      for(const slot of ["cover","logo"] as const){
        const image=images[slot];
        if(image===undefined) continue;
        if(image===null) db.prepare("DELETE FROM shop_images WHERE owner=? AND slot=?").run(owner,slot);
        else db.prepare(`INSERT INTO shop_images(owner,slot,photoId,photo) VALUES(?,?,?,?)
          ON CONFLICT(owner,slot) DO UPDATE SET photoId=excluded.photoId,photo=excluded.photo`)
          .run(owner,slot,randomUUID(),image);
      }
      db.exec("COMMIT");
    } catch(error) {
      db.exec("ROLLBACK");
      throw error;
    }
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
  return {list,published,save,appearance,saveAppearance,
    publish(owner:string,on:boolean){
      if(on && !list(owner).length) return "Сначала добавьте товар.";
      db.prepare(on?"INSERT OR IGNORE INTO published_shops VALUES(?)":"DELETE FROM published_shops WHERE owner=?").run(owner);
    },
    archive(owner:string,id:string,on:boolean){
      if(!db.prepare("UPDATE listings SET archived=? WHERE owner=? AND id=?").run(Number(on),owner,id).changes) return "Товар не найден.";
      if(on && !list(owner).length) db.prepare("DELETE FROM published_shops WHERE owner=?").run(owner);
    },
    deleteArchived(owner:string,id:string){
      if(!db.prepare("DELETE FROM listings WHERE owner=? AND id=? AND archived=1").run(owner,id).changes)
        return "Товар не найден в архиве.";
    },
    photo(id:string,viewer?:string){
      return db.prepare(`SELECT photo FROM listings WHERE photoId=:id AND
        (owner=:viewer OR (archived=0 AND owner IN (SELECT owner FROM published_shops)))
        UNION ALL
        SELECT photo FROM shop_images WHERE photoId=:id AND
        (owner=:viewer OR owner IN (SELECT owner FROM published_shops))`)
        .get({id,viewer:viewer??""})?.photo as Uint8Array|undefined;
    }
  };
}
