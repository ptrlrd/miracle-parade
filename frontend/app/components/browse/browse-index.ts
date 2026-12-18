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

export const INDEX_TIMEOUT_MS = 15000;

export function validItems(data: unknown): BrowseItem[] | null {
  const items = (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return null;
  const sound = items.every(
    (item) =>
      typeof item === "object" &&
      item !== null &&
      typeof item.id === "string" &&
      typeof item.slug === "string" &&
      typeof item.href === "string" &&
      typeof item.name === "string" &&
      typeof item.fields === "object" &&
      item.fields !== null,
  );
  return sound ? (items as BrowseItem[]) : null;
}

export async function fetchBrowseItems(url: string, timeoutMs = INDEX_TIMEOUT_MS): Promise<BrowseItem[]> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Browse index timed out"));
    }, timeoutMs);
  });
  const answer = (async () => {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Browse index answered ${response.status}`);
    const items = validItems(await response.json());
    if (!items) throw new Error("Browse index has no usable items");
    return items;
  })();
  try {
    return await Promise.race([answer, expired]);
  } finally {
    clearTimeout(timer);
    answer.catch(() => undefined);
  }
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
  const pending = fetchBrowseItems(url)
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
