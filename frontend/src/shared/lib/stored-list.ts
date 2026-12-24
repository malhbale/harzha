export type ListSnapshot<T> = { items: T[]; revision: number };
export type ListChange<T> = (current: T[]) => T[];

type ListStorage = Pick<Storage, "getItem" | "setItem">;

// Retain the previous per-shop JSON arrays, including their order. A refresh
// only reads. Only an explicit user action can write a new snapshot.
export function createStoredList<T>(
  key: string, storage: ListStorage | undefined, normalize: (value: unknown) => T[],
  publish: (snapshot: ListSnapshot<T>) => void,
) {
  let current: ListSnapshot<T> = { items: [], revision: 0 };

  function read() {
    if (!storage) return current.items;
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      storage = undefined;
      return current.items;
    }
    try { return normalize(JSON.parse(raw ?? "[]")); } catch { return []; }
  }

  function refresh(force = false) {
    const items = read();
    if (force || JSON.stringify(items) !== JSON.stringify(current.items)) {
      current = { items, revision: current.revision + 1 };
      publish(current);
    }
    return current;
  }

  function commit(change: ListChange<T>) {
    const { items, revision } = refresh();
    const next = change(items);
    const raw = JSON.stringify(next);
    if (raw === JSON.stringify(items)) return false;
    try {
      storage?.setItem(key, raw);
    } catch {
      // Keep using memory after a rejected write. Rereading the stale value
      // from disk would otherwise erase subsequent edits.
      storage = undefined;
    }
    current = { items: next, revision };
    publish(current);
    return true;
  }

  function onStorage(event: Pick<StorageEvent, "storageArea" | "key" | "newValue">) {
    if (!storage || event.storageArea !== storage || (event.key !== key && event.key !== null)) return;
    // Two queued changes can restore the same values. Invalidate the old
    // checkout even then. Read the actual list, not the queued event value.
    refresh(event.newValue !== JSON.stringify(current.items));
  }

  current.items = read();
  return { initial: current, refresh, commit, onStorage, get persistent() { return !!storage; } };
}
