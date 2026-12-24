"use client";

import { useEffect, useRef, useState } from "react";
import { createStoredList, type ListChange, type ListSnapshot } from "./stored-list";

type Session<T> = {
  scope: string;
  update: (change: ListChange<T>) => Promise<boolean>;
  read: () => ListSnapshot<T> | null;
};

export function useStoredList<T>(key: string, persist: boolean, normalize: (value: unknown) => T[]) {
  const scope = (persist ? "store:" : "preview:") + key;
  const [state, setState] = useState<{ scope: string; snapshot: ListSnapshot<T> }>();
  const session = useRef<Session<T> | null>(null);

  useEffect(() => {
    let active = true;
    const queued = new Set<() => boolean>();
    let storage: Storage | undefined;
    if (persist) {
      try { storage = window.localStorage; } catch { /* Memory only in restricted browsers. */ }
    }
    const list = createStoredList(key, storage, normalize, snapshot => {
      if (active) setState({ scope, snapshot });
    });

    async function update(change: ListChange<T>) {
      let result = false;
      function commit() {
        if (queued.delete(commit)) result = list.commit(change);
        return result;
      }
      // Serialize read-modify-write across tabs where Web Locks are available.
      // Even without Locks, reread just before applying the user's intent.
      queued.add(commit);
      try {
        if (list.persistent && navigator.locks) return await navigator.locks.request(key, commit);
      } catch (error) {
        if (!queued.has(commit)) throw error;
      }
      return commit();
    }

    function onShow() { if (list.persistent) list.refresh(); }

    // Navigation can discard a queued Web Locks callback. Finish only the
    // pending actions, once, while the page can still access local storage.
    function flush() { for (const commit of queued) commit(); }

    setState({ scope, snapshot: list.initial });
    // The cart panel can remount on an external update while a local change
    // is still queued. Never prepare an order from that intermediate list.
    session.current = { scope, update, read: () => queued.size ? null : list.refresh() };
    if (list.persistent) {
      window.addEventListener("storage", list.onStorage);
      window.addEventListener("pageshow", onShow);
      window.addEventListener("pagehide", flush);
      document.addEventListener("visibilitychange", onShow);
    }
    return () => {
      active = false;
      flush();
      session.current = null;
      window.removeEventListener("storage", list.onStorage);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [scope, key, persist, normalize]);

  const loaded = state?.scope === scope ? state.snapshot : undefined;
  return {
    items: loaded?.items ?? [],
    ready: !!loaded,
    revision: loaded?.revision ?? 0,
    isCurrent: () => !!loaded && session.current?.scope === scope && session.current.read() === loaded,
    update: (change: ListChange<T>) => session.current?.scope === scope
      ? session.current.update(change) : Promise.resolve(false),
  };
}
