import { useCallback, useSyncExternalStore } from "react";
import type { BrowseItem } from "./types";

const loaded = new Map<string, BrowseItem[]>();
const loading = new Map<string, Promise<void>>();
const failed = new Set<string>();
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

async function fetchItems(url: string): Promise<BrowseItem[]> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Browse index answered ${response.status}`);
  const data: unknown = await response.json();
  const items = (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error("Browse index has no items");
  return items as BrowseItem[];
}

export type BrowseIndexStatus = "idle" | "loading" | "loaded" | "failed";

export function browseIndexStatus(url: string): BrowseIndexStatus {
  if (loaded.has(url)) return "loaded";
  if (loading.has(url)) return "loading";
  return failed.has(url) ? "failed" : "idle";
}

export function requestBrowseIndex(url: string): void {
  if (loaded.has(url) || loading.has(url)) return;
  failed.delete(url);
  const pending = fetchItems(url)
    .then((items) => {
      loaded.set(url, items);
    })
    .catch(() => {
      failed.add(url);
    })
    .finally(() => {
      loading.delete(url);
      notify();
    });
  loading.set(url, pending);
  notify();
}

export function useBrowseIndex(url: string): {
  index: BrowseItem[] | null;
  failed: boolean;
  request: () => void;
} {
  const index = useSyncExternalStore(
    subscribe,
    () => loaded.get(url) ?? null,
    () => null,
  );
  const hasFailed = useSyncExternalStore(
    subscribe,
    () => failed.has(url) && !loading.has(url),
    () => false,
  );
  const request = useCallback(() => requestBrowseIndex(url), [url]);
  return { index, failed: hasFailed, request };
}
