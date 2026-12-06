import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { EntityKind } from "@/types/game-data";

export const FOUND_STORAGE_KEY = "mp-found";
export const FOUND_EVENT = "mp-found-change";

export type FoundMap = Readonly<Record<string, EntityKind>>;

const EMPTY: FoundMap = Object.freeze({});
let cachedRaw: string | null | undefined;
let cached: FoundMap = EMPTY;

function parse(raw: string | null): FoundMap {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return EMPTY;
    const out: Record<string, EntityKind> = {};
    for (const [id, kind] of Object.entries(data)) {
      if (typeof kind === "string") out[id] = kind as EntityKind;
    }
    return out;
  } catch {
    return EMPTY;
  }
}

export function readFound(): FoundMap {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(FOUND_STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

function write(next: FoundMap): void {
  cached = next;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(FOUND_STORAGE_KEY, raw);
    cachedRaw = raw;
  } catch {
    cachedRaw = undefined;
  }
  window.dispatchEvent(new Event(FOUND_EVENT));
}

export function replaceFound(next: FoundMap): void {
  if (JSON.stringify(next) === JSON.stringify(readFound())) return;
  write({ ...next });
}

export function setFound(id: string, kind: EntityKind, found: boolean): void {
  const current = readFound();
  if (found === id in current) return;
  const next: Record<string, EntityKind> = { ...current };
  if (found) next[id] = kind;
  else delete next[id];
  write(next);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(FOUND_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FOUND_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const serverSnapshot = () => EMPTY;
const noopSubscribe = () => () => {};

export function useFoundReady(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export function useFoundMap(): FoundMap {
  return useSyncExternalStore(subscribe, readFound, serverSnapshot);
}

export function useFound(id: string, kind: EntityKind): { found: boolean; toggle: () => void } {
  const found = id in useFoundMap();
  const toggle = useCallback(() => setFound(id, kind, !(id in readFound())), [id, kind]);
  return { found, toggle };
}

export function useFoundAmong(ids: readonly string[]): number {
  const map = useFoundMap();
  return useMemo(() => ids.reduce((n, id) => n + (id in map ? 1 : 0), 0), [ids, map]);
}

export function useFoundTally(kinds: readonly EntityKind[]): number {
  const map = useFoundMap();
  return useMemo(
    () => Object.values(map).reduce((n, kind) => n + (kinds.includes(kind) ? 1 : 0), 0),
    [kinds, map],
  );
}
