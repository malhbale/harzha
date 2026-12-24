import { useEffect, useState } from "react";

export function useFavorites(slug: string, persist = true) {
  const storageKey = "harzha.favorites." + slug;
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    if (!persist) return;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) setIds(saved.filter((id) => typeof id === "string"));
    } catch { /* Хранилище может быть недоступно во встроенном браузере. */ }
  }, [persist, storageKey]);

  function toggle(id: string) {
    const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
    setIds(next);
    if (!persist) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch { /* Оставляем выбор в памяти до перезагрузки. */ }
  }

  return { ids, toggle };
}
