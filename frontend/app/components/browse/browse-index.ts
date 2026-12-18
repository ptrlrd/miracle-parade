import { useCallback, useSyncExternalStore } from "react";
import type { BrowseItem } from "./types";

const loaded = new Map<string, BrowseItem[]>();
const loading = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function requestBrowseIndex(url: string): void {
  if (loaded.has(url) || loading.has(url)) return;
  const pending = fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(`Browse index answered ${response.status}`);
      return response.json() as Promise<{ items: BrowseItem[] }>;
    })
    .then((data) => {
      loaded.set(url, data.items);
    })
    .catch(() => undefined)
    .finally(() => {
      loading.delete(url);
      notify();
    });
  loading.set(url, pending);
}

export function useBrowseIndex(url: string): { index: BrowseItem[] | null; request: () => void } {
  const index = useSyncExternalStore(
    subscribe,
    () => loaded.get(url) ?? null,
    () => null,
  );
  const request = useCallback(() => requestBrowseIndex(url), [url]);
  return { index, request };
}
