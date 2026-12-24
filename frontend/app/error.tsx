"use client";

import { HarzhaLogo } from "@/shared/ui/harzha-logo";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="route-state">
    <HarzhaLogo />
    <h1>Не удалось открыть страницу</h1>
    <p role="alert">Проверьте соединение и попробуйте ещё раз.</p>
    <button className="primary-button" onClick={retry}>Повторить</button>
  </main>;
}
