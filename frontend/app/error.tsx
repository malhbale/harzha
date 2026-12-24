"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="route-state"><h1>Не удалось открыть страницу</h1>
    <p role="alert">Проверьте соединение и попробуйте ещё раз.</p>
    <button className="primary-button" onClick={retry}>Повторить</button>
  </main>;
}
