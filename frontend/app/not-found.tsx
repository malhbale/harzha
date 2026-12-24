import Link from "next/link";
import { HarzhaLogo } from "@/shared/ui/harzha-logo";

export default function NotFound() {
  return <main className="route-state">
    <HarzhaLogo />
    <h1>Страница недоступна</h1>
    <p>Проверьте адрес. Страница могла измениться, а витрина может быть закрыта.</p>
    <Link className="secondary-button" href="/">На главную</Link>
  </main>;
}
