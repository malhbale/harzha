import { useStoredList } from "@/shared/lib/use-stored-list";

function normalizeFavorites(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string"))] : [];
}

export function useFavorites(slug: string, persist = true) {
  const { items: ids, ready, update } = useStoredList(`harzha.favorites.${slug}`, persist, normalizeFavorites);

  function toggle(id: string) {
    const remove = ids.includes(id);
    return update(current => {
      const present = current.includes(id);
      if (remove) return present ? current.filter(item => item !== id) : current;
      return present ? current : [...current, id];
    });
  }

  return { ids, ready, toggle };
}
