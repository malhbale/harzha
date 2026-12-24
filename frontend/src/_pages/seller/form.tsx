"use client";

import { useState, useTransition, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { Feedback } from "@/shared/ui/feedback";
import s from "./auth.module.css";
import Link from "next/link";
import { authenticate, authenticateNative } from "./actions";

export function SellerForm({register,initialError}:{register:boolean;initialError:string}) {
  const [name,setName]=useState("");
  const [password, setPassword] = useState("");
  const [visible,toggle]=useState(false);
  const [error, setError] = useState(initialError);
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setError("");
    start(async () => {
      try {
        setError(await authenticate(register, data));
      } catch (reason) {
        unstable_rethrow(reason);
        setError("Нет связи с сервером. Проверьте соединение и повторите попытку.");
      }
    });
  }
  return <form action={authenticateNative.bind(null, register)} onSubmit={submit} className={s.form}>
    <h1>{register?"Создать магазин":"Вход в магазин"}</h1>
    <div>
      <label htmlFor="nick">Ник в Instagram</label>
      <div className={`control ${s.field}`}><span>@</span><input id="nick" name="name" required maxLength={31} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="mila.store" value={name} onChange={e=>setName(e.target.value.trim().replace(/^@/,"").toLowerCase())}/></div>
      {register && <small>{name ? <>Название магазина — <b>{name}</b></> : "До 30 знаков. Латинские буквы, цифры, точка и подчёркивание."}</small>}
    </div>
    <div>
      <label htmlFor="password">Пароль Harzha</label>
      <div className={`control ${s.field}`}><input id="password" value={password} onChange={event => setPassword(event.target.value)} type={visible?"text":"password"} name="password" aria-describedby={register ? "password-hint" : undefined} minLength={10} maxLength={128} required autoComplete={register?"new-password":"current-password"}/><button type="button" onClick={()=>toggle(!visible)}>{visible?"Скрыть":"Показать"}</button></div>
      {register && <small id="password-hint">От 10 до 128 символов. Придумайте отдельный пароль для Harzha.</small>}
    </div>
    <Feedback error={error} />
    <button className="primary-button" aria-busy={pending} disabled={pending}>{pending?register ? "Создаём магазин…" : "Входим…":register?"Создать магазин":"Войти"}</button>
    <p>{register?"Уже есть магазин?":"Ещё нет магазина?"} <Link href={register?"/login":"/register"}>{register?"Войти":"Зарегистрироваться"}</Link></p>
  </form>;
}
