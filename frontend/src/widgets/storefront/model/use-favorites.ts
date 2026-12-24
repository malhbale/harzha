import { useEffect, useState } from "react";

const storageKey = "harzha.favorites.demo";

export function useFavorites() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) setIds(saved.filter((id) => typeof id === "string"));
    } catch { /* Хранилище может быть недоступно во встроенном браузере. */ }
  }, []);

  function toggle(id: string) {
    const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
    setIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch { /* Оставляем выбор в памяти до перезагрузки. */ }
  }

  return { ids, toggle };
}
