"use client";

import { useState, useEffect, useRef } from "react";
import type { FormEvent } from "react";
import type { Send } from "./dashboard";
import type { Listing } from "@/entities/seller";
import { ProductPhoto } from "@/entities/product";
import { formatRubles } from "@/shared/lib/money";

type Props = { items: Listing[]; busy: boolean; send: Send; clearError: () => void };

export function Inventory({ items, busy, send, clearError }: Props) {
  const [archive,setArchive]=useState(false);
  const [editor,setEditor]=useState<Listing|null|undefined>();
  const active=items.filter(p=>!p.archived);
  const rows=items.filter(p=>p.archived===archive);
  function open(item?:Listing|null){
    clearError();
    setEditor(item);
    window.scrollTo(0,0);
  }
  async function save(data: FormData) {
    if (await send("save", data, editor?.id)) {
      setArchive(false);
      open();
    }
  }
  function remove(item: Listing) {
    if (window.confirm("Удалить «" + item.title + "» навсегда? Товар и его фото нельзя будет восстановить.")) {
      void send("delete", undefined, item.id);
    }
  }
  if(editor!==undefined) return <Editor item={editor} categories={[...new Set(items.map(p=>p.category))]}
    busy={busy} cancel={()=>open()} save={save}/>;
  return <section className="inventory">
    {!!items.length && <div className="manage-tools list-heading">
      <div className="manage-tools">
        <button className="option" aria-pressed={!archive} onClick={()=>setArchive(false)}>В каталоге · {active.length}</button>
        <button className="option" aria-pressed={archive} onClick={()=>setArchive(true)}>Архив · {items.length-active.length}</button>
      </div>
      <button className="primary-button" disabled={busy} onClick={()=>open(null)}>+ Добавить товар</button>
    </div>}
    {!items.length ? <div className="first-product"><h3>В каталоге пока нет товаров</h3>
      <button className="primary-button" onClick={()=>open(null)}>+ Добавить первый товар</button></div> :
      !rows.length && <p className="empty">{archive?"Архив пуст":"Все товары в архиве"}</p>}
    {rows.map(item=><article className="inventory-row" key={item.id}>
      <ProductPhoto product={item} decorative/>
      <div><h3>{item.title}</h3><p>{item.category} · {item.variants.some(v=>v.inStock)?"В наличии":"Нет в наличии"}</p>
        <strong>{formatRubles(item.priceKopecks)}</strong></div>
      <div className="manage-tools">
        {archive && <button className="option delete-item" disabled={busy} onClick={()=>remove(item)}>Удалить</button>}
        {!archive && <button className="option" onClick={()=>open(item)} disabled={busy}>Изменить</button>}
        <button className="option" disabled={busy} onClick={()=>send("archive",undefined,item.id,!archive)}>{archive?"Вернуть в каталог":"В архив"}</button>
      </div>
    </article>)}
  </section>;
}

type EditorProps={item:Listing|null; categories:string[]; busy:boolean; cancel:()=>void; save:(form:FormData)=>void};
function Editor({item,categories,busy,cancel,save}:EditorProps){
  const [variants,setVariants]=useState(item?.variants??[{id:"first",color:"",size:"",inStock:true}]);
  const [image,setImage]=useState(item?.image);
  const sequence=useRef(0);
  useEffect(()=>()=>{if(image?.startsWith("blob:")) URL.revokeObjectURL(image);},[image]);
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    save(new FormData(e.currentTarget));
  }
  return <form className="inventory editor" onSubmit={submit}>
    <button className="back-products" type="button" disabled={busy} onClick={cancel}>← К товарам</button>
    <h2>{item?"Редактирование товара":"Новый товар"}</h2>
    <fieldset disabled={busy}>
      <div className="edit-grid">
        <label className="photo-input">
          {image ? <img src={image} alt="Фото товара"/> : <strong>+ Добавить фото</strong>}
          <span>{image?"Заменить фото":"JPG, PNG, WebP · до 8 МБ"}</span>
          <input type="file" name="photo" required={!item} aria-label="Фото товара" accept="image/jpeg,image/png,image/webp" onChange={event=>{
            const file=event.target.files?.[0];
            setImage(file?URL.createObjectURL(file):item?.image);
          }}/>
        </label>
        <div className="fields">
          <label>Название<input name="title" placeholder="Рубашка из льна" defaultValue={item?.title} maxLength={100} required/></label>
          <label>Цена, ₽<input name="price" placeholder="3900" inputMode="decimal" defaultValue={item?item.priceKopecks/100:""} required/></label>
          <label>Категория<input list="categories" name="category" placeholder="Рубашки" defaultValue={item?.category} maxLength={48} required/></label>
          <datalist id="categories">{categories.map(x=><option key={x} value={x}/>)}</datalist>
          <label>Описание<textarea name="description" rows={3} maxLength={1500} placeholder="Необязательно" defaultValue={item?.description}/></label>
        </div>
      </div>
      <h2>Цвет и размер</h2>
      {variants.map((v,i)=><div key={v.id} className="variant-line">
        <input aria-label={"Цвет "+(i+1)} name="color" placeholder="Молочный" defaultValue={v.color} maxLength={40} required/>
        <input aria-label={"Размер "+(i+1)} name="size" placeholder="M" defaultValue={v.size} maxLength={24} required/>
        <label><input name="stock" type="checkbox" value={i} defaultChecked={v.inStock}/> В наличии</label>
        {variants.length>1 && <button type="button" aria-label={"Удалить вариант "+(i+1)} onClick={()=>setVariants(variants.filter(x=>x!==v))}>×</button>}
      </div>)}
      <button type="button" className="option" disabled={variants.length>=100} onClick={()=>setVariants([...variants,{id:"new"+sequence.current++,color:"",size:"",inStock:true}])}>+ Добавить вариант</button>
      <div className="manage-tools editor-end">
        <button className="primary-button">{busy?"Сохраняем…":"Сохранить товар"}</button>
        <button className="secondary-button" type="button" onClick={cancel}>Отмена</button>
      </div>
    </fieldset>
  </form>;
}
