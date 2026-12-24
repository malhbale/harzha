import Link from "next/link";
import { HarzhaLogo } from "./harzha-logo";
import { ThemeToggle } from "./theme-toggle";

export function PlatformHeader({ login = false }: { login?: boolean }) {
  return <header className="home-header">
    <Link href="/" aria-label="Harzha, главная"><HarzhaLogo /></Link>
    <nav aria-label="Навигация">
      <ThemeToggle />
      {login && <Link href="/login">Войти</Link>}
    </nav>
  </header>;
}
