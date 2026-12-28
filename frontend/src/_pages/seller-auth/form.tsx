"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { authenticate, authenticateNative } from "./actions";
import s from "./auth.module.css";

function readNick(input: HTMLInputElement) {
  const name = input.value.trim().replace(/^@/, "").toLowerCase();
  if (name !== input.value) {
    const caret = input.selectionStart ?? input.value.length;
    const prefix = input.value.slice(0, caret).trimStart().replace(/^@/, "");
    input.value = name;
    input.setSelectionRange(prefix.length, prefix.length);
  }
  return name;
}

function nickError(name: string) {
  if (name.length > 30) return "В нике может быть до 30 знаков.";
  if (/[^a-z0-9_.]/.test(name)) return "Используйте латинские буквы, цифры, точку и подчёркивание.";
  if (name.startsWith(".") || name.endsWith(".") || name.includes("..")) {
    return "Точка допустима только между знаками и не может повторяться подряд.";
  }
  return "";
}

export function SellerForm({ register, initialError }: { register: boolean; initialError: string }) {
  const [name, setName] = useState("");
  const nick = useRef<HTMLInputElement>(null);
  const submission = useRef<HTMLDivElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(initialError);
  const [pending, start] = useTransition();
  const issue = nickError(name);

  // A browser can autofill both fields before hydration. Preserve the DOM
  // values and only use React state for the address preview and errors.
  useEffect(() => {
    if (nick.current?.value) setName(readNick(nick.current));
  }, []);

  useLayoutEffect(() => {
    const area = submission.current;
    const message = notice.current;
    if (pending || !error || !area || !message) return;
    const active = document.activeElement;
    if (active !== document.body && !area.closest("form")?.contains(active)) return;
    const fits = area.offsetHeight + 24 <= (window.visualViewport?.height ?? window.innerHeight);
    if (!fits || !area.contains(active)) message.focus({ preventScroll: true });
    (fits ? area : message).scrollIntoView({ block: fits ? "nearest" : "start", behavior: "instant" });
  }, [error, pending]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (nick.current) {
      const current = readNick(nick.current);
      setName(current);
      if (!current || nickError(current)) {
        nick.current.focus();
        nick.current.reportValidity();
        return;
      }
    }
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
    <div className={s.heading}>
      <h1>{register ? "Создать магазин" : "Вход в магазин"}</h1>
      {register && <p>Ник в Instagram станет названием магазина и&nbsp;вашим логином в Harzha.</p>}
    </div>
    <div>
      <label htmlFor="nick">Ник в Instagram</label>
      <div className={`control ${s.field}`} data-error={!!issue}>
        <span aria-hidden="true">@</span>
        <input ref={nick} id="nick" name="name" required maxLength={31} autoComplete="username" autoCapitalize="none"
          spellCheck={false} placeholder="polka.store" readOnly={pending}
          aria-invalid={!!issue} aria-describedby={issue || register ? "nick-hint" : undefined}
          onChange={event => {
            setName(readNick(event.currentTarget));
            setError("");
          }} />
      </div>
      {(issue || register) && <small id="nick-hint" aria-live="polite" data-error={!!issue}>
        {issue || (name ? <>Адрес витрины — <b>/{name}</b></> : "До 30 знаков. Латинские буквы, цифры, точка и подчёркивание.")}
      </small>}
    </div>
    <div>
      <label htmlFor="password">Пароль Harzha</label>
      <div className={`control ${s.field}`}>
        <input id="password" readOnly={pending} onChange={() => setError("")}
          type={visible ? "text" : "password"} name="password"
          aria-describedby={register ? "password-hint" : undefined} minLength={10} maxLength={128}
          required autoComplete={register ? "new-password" : "current-password"} />
        <button type="button" onClick={() => setVisible(!visible)} aria-controls="password">{visible ? "Скрыть" : "Показать"}</button>
      </div>
      {register && <small id="password-hint">Придумайте отдельный пароль от 10 до 128 символов. Пароль от Instagram не нужен.</small>}
    </div>
    <div className={s.submission} ref={submission}>
      {error && <p className="feedback" role="alert" tabIndex={-1} ref={notice}>{error}</p>}
      <button className="primary-button" aria-busy={pending} aria-disabled={pending}>
        {pending ? register ? "Создаём магазин…" : "Входим…" : register ? "Создать магазин" : "Войти"}
      </button>
    </div>
    <p className={s.alternative}>
      {register ? "Уже есть магазин?" : "Ещё нет магазина?"}{" "}
      <Link href={register ? "/login" : "/register"}>{register ? "Войти" : "Зарегистрироваться"}</Link>
    </p>
  </form>;
}
