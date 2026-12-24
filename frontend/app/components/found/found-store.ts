import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { EntityKind } from "@/types/game-data";

export const FOUND_STORAGE_KEY = "mp-found";
export const FOUND_EVENT = "mp-found-change";
export const FOUND_PENDING_KEY = "mp-found-pending";
export const FOUND_CHANGES_MAX = 2000;

export type FoundMap = Readonly<Record<string, EntityKind>>;
export type FoundOp = "add" | "remove";
export type FoundPending = Readonly<Record<string, { op: FoundOp; kind: EntityKind }>>;
export interface FoundChanges {
  add: Record<string, EntityKind>;
  remove: string[];
}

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

export function asFoundPending(data: unknown): FoundPending {
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const out: Record<string, { op: FoundOp; kind: EntityKind }> = {};
  for (const [id, change] of Object.entries(data as Record<string, unknown>)) {
    const { op, kind } = (change ?? {}) as { op?: unknown; kind?: unknown };
    if ((op === "add" || op === "remove") && typeof kind === "string") {
      out[id] = { op, kind: kind as EntityKind };
    }
  }
  return out;
}

export function readFoundPending(): FoundPending {
  try {
    return asFoundPending(JSON.parse(window.localStorage.getItem(FOUND_PENDING_KEY) ?? "null"));
  } catch {
    return {};
  }
}

function writePending(next: FoundPending): void {
  try {
    if (Object.keys(next).length === 0) window.localStorage.removeItem(FOUND_PENDING_KEY);
    else window.localStorage.setItem(FOUND_PENDING_KEY, JSON.stringify(next));
  } catch {
  }
}

export function clearFoundPending(sent: FoundPending): void {
  const left = { ...readFoundPending() };
  for (const [id, change] of Object.entries(sent)) {
    if (left[id]?.op === change.op) delete left[id];
  }
  writePending(left);
}

export function restoreFoundPending(kept: FoundPending): void {
  writePending({ ...kept, ...readFoundPending() });
}

export function forgetFoundPending(): void {
  writePending({});
}

export function keepAddsOnly(): void {
  writePending(
    Object.fromEntries(Object.entries(readFoundPending()).filter(([, change]) => change.op === "add")),
  );
}

export function queueFoundAdds(found: FoundMap, server: Readonly<Record<string, string>>): void {
  const pending = { ...readFoundPending() };
  for (const [id, kind] of Object.entries(found)) {
    if (!(id in server) && !pending[id]) pending[id] = { op: "add", kind };
  }
  writePending(pending);
}

export function foundChanges(pending: FoundPending, limit = FOUND_CHANGES_MAX): FoundChanges {
  const changes: FoundChanges = { add: {}, remove: [] };
  for (const [id, change] of Object.entries(pending).slice(0, limit)) {
    if (change.op === "add") changes.add[id] = change.kind;
    else changes.remove.push(id);
  }
  return changes;
}

export function withPending(server: Readonly<Record<string, string>>, pending: FoundPending): FoundMap {
  const next: Record<string, EntityKind> = { ...(server as Record<string, EntityKind>) };
  for (const [id, change] of Object.entries(pending)) {
    if (change.op === "add") next[id] = change.kind;
    else delete next[id];
  }
  return next;
}

export function setFound(id: string, kind: EntityKind, found: boolean): void {
  const current = readFound();
  if (found === id in current) return;
  const next: Record<string, EntityKind> = { ...current };
  if (found) next[id] = kind;
  else delete next[id];
  writePending({ ...readFoundPending(), [id]: { op: found ? "add" : "remove", kind } });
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
