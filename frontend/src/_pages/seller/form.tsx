"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { authenticate } from "./actions";

export function SellerForm({register,initialError}:{register:boolean;initialError:string}) {
  const [name,setName]=useState("");
  const [visible,toggle]=useState(false);
  const [error,action,pending]=useActionState(authenticate.bind(null,register),initialError);
  return <form action={action} className="seller-form">
    <h1>{register?"Создать магазин":"Вход в магазин"}</h1>
    <div>
      <label htmlFor="nick">Ник в Instagram</label>
      <div className="seller-field"><span>@</span><input id="nick" name="name" required maxLength={31} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="mila.store" value={name} onChange={e=>setName(e.target.value.trim().replace(/^@/,"").toLowerCase())}/></div>
      {register && <small>{name ? <>Название магазина — <b>{name}</b></> : "Ник станет названием магазина."}</small>}
    </div>
    <div>
      <label htmlFor="password">Пароль Harzha</label>
      <div className="seller-field"><input id="password" type={visible?"text":"password"} name="password" placeholder={register?"Минимум 10 символов":"Введите пароль"} minLength={10} maxLength={128} required autoComplete={register?"new-password":"current-password"}/><button type="button" onClick={()=>toggle(!visible)}>{visible?"Скрыть":"Показать"}</button></div>
      {register && <small>Придумайте отдельный пароль для Harzha.</small>}
    </div>
    {error && <p role="alert">{error}</p>}
    <button className="primary-button" disabled={pending}>{pending?"Подождите…":register?"Создать магазин":"Войти"}</button>
    <p>{register?"Уже есть магазин?":"Ещё нет магазина?"} <Link href={register?"/login":"/register"}>{register?"Войти":"Зарегистрироваться"}</Link></p>
  </form>;
}
