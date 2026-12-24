import Link from "next/link";

export default function NotFound() {
  return <main className="route-state"><h1>Страница недоступна</h1>
    <p>Проверьте адрес. Страница могла измениться, а витрина может быть закрыта.</p>
    <Link className="secondary-button" href="/">На главную</Link>
  </main>;
}
