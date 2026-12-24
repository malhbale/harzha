import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";

export function PlatformHeader({ login = false }: { login?: boolean }) {
  return <header className="home-header">
    <Link href="/" className="harzha-logo">harzha<span>.</span></Link>
    <nav aria-label="Навигация">
      <ThemeToggle />
      {login && <Link href="/login">Войти</Link>}
    </nav>
  </header>;
}
