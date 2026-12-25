import { useCallback, useMemo, useSyncExternalStore } from "react";
import { setFound, readFound } from "./found-store";

export const STARS_STORAGE_KEY = "mp-stars";
export const STARS_PENDING_KEY = "mp-stars-pending";
export const STARS_EVENT = "mp-stars-change";
export const STARS_CHANGES_MAX = 2000;
export const MAX_STAR_LEVEL = 3;

export type StarLevel = 0 | 1 | 2 | 3;
export interface StarMark {
  level: StarLevel;
  radiant: boolean;
}
export type StarMap = Readonly<Record<string, StarMark>>;
export type StarPendingMode = "set" | "merge";
export type StarPending = Readonly<Record<string, StarMark & { mode: StarPendingMode }>>;
export interface StarChanges {
  set: Record<string, StarMark>;
  merge: Record<string, StarMark>;
}

const EMPTY: StarMap = Object.freeze({});
const NONE: StarMark = Object.freeze({ level: 0, radiant: false });
let cachedRaw: string | null | undefined;
let cached: StarMap = EMPTY;

function asMark(value: unknown): StarMark | null {
  if (!value || typeof value !== "object") return null;
  const { level, radiant } = value as { level?: unknown; radiant?: unknown };
  if (typeof level !== "number" || !Number.isInteger(level) || level < 0 || level > MAX_STAR_LEVEL) return null;
  if (typeof radiant !== "boolean") return null;
  return level === 0 && !radiant ? null : { level: level as StarLevel, radiant };
}

function parseMap(raw: string | null): StarMap {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return EMPTY;
    const out: Record<string, StarMark> = {};
    for (const [id, value] of Object.entries(data)) {
      const mark = asMark(value);
      if (mark) out[id] = mark;
    }
    return out;
  } catch {
    return EMPTY;
  }
}

export function sameMark(a: StarMark | undefined, b: StarMark | undefined): boolean {
  const left = a ?? NONE;
  const right = b ?? NONE;
  return left.level === right.level && left.radiant === right.radiant;
}

export function higherMark(a: StarMark | undefined, b: StarMark | undefined): StarMark {
  const left = a ?? NONE;
  const right = b ?? NONE;
  return {
    level: Math.max(left.level, right.level) as StarLevel,
    radiant: left.radiant || right.radiant,
  };
}

export function readStars(): StarMap {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STARS_STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseMap(raw);
  }
  return cached;
}

function write(next: StarMap): void {
  cached = next;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(STARS_STORAGE_KEY, raw);
    cachedRaw = raw;
  } catch {
    cachedRaw = undefined;
  }
  window.dispatchEvent(new Event(STARS_EVENT));
}

export function replaceStars(next: StarMap): void {
  if (JSON.stringify(next) === JSON.stringify(readStars())) return;
  write({ ...next });
}

export function asStarsPending(data: unknown): StarPending {
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const out: Record<string, StarMark & { mode: StarPendingMode }> = {};
  for (const [id, change] of Object.entries(data as Record<string, unknown>)) {
    const mode = (change as { mode?: unknown } | null)?.mode;
    if (mode !== "set" && mode !== "merge") continue;
    const mark = asMark(change) ?? NONE;
    if (mode === "merge" && mark === NONE) continue;
    out[id] = { ...mark, mode };
  }
  return out;
}

export function readStarsPending(): StarPending {
  try {
    return asStarsPending(JSON.parse(window.localStorage.getItem(STARS_PENDING_KEY) ?? "null"));
  } catch {
    return {};
  }
}

function writePending(next: StarPending): void {
  try {
    if (Object.keys(next).length === 0) window.localStorage.removeItem(STARS_PENDING_KEY);
    else window.localStorage.setItem(STARS_PENDING_KEY, JSON.stringify(next));
  } catch {
  }
}

export function clearStarsPending(sent: StarPending): void {
  const left = { ...readStarsPending() };
  for (const [id, change] of Object.entries(sent)) {
    const now = left[id];
    if (now && now.mode === change.mode && sameMark(now, change)) delete left[id];
  }
  writePending(left);
}

export function restoreStarsPending(kept: StarPending): void {
  writePending({ ...kept, ...readStarsPending() });
}

export function forgetStarsPending(): void {
  writePending({});
}

export function queueStarMerges(local: StarMap, server: Readonly<Record<string, StarMark>>): void {
  const pending = { ...readStarsPending() };
  for (const [id, mark] of Object.entries(local)) {
    if (pending[id]) continue;
    if (!sameMark(higherMark(server[id], mark), server[id])) pending[id] = { ...mark, mode: "merge" };
  }
  writePending(pending);
}

export function starChanges(pending: StarPending, limit = STARS_CHANGES_MAX): StarChanges {
  const changes: StarChanges = { set: {}, merge: {} };
  for (const [id, change] of Object.entries(pending).slice(0, limit)) {
    const mark = { level: change.level, radiant: change.radiant };
    if (change.mode === "set") changes.set[id] = mark;
    else changes.merge[id] = mark;
  }
  return changes;
}

export function withStarsPending(
  server: Readonly<Record<string, StarMark>> | undefined,
  pending: StarPending,
): StarMap {
  const next: Record<string, StarMark> = { ...(server ?? {}) };
  for (const [id, change] of Object.entries(pending)) {
    const mark = { level: change.level, radiant: change.radiant };
    if (change.mode === "merge") next[id] = higherMark(next[id], mark);
    else if (mark.level === 0 && !mark.radiant) delete next[id];
    else next[id] = mark;
  }
  return next;
}

export function setStars(id: string, mark: StarMark): void {
  const current = readStars();
  const empty = mark.level === 0 && !mark.radiant;
  const next: Record<string, StarMark> = { ...current };
  if (empty) delete next[id];
  else next[id] = { level: mark.level, radiant: mark.radiant };
  if (sameMark(current[id], next[id]) && !(id in readStarsPending())) return;
  writePending({ ...readStarsPending(), [id]: { level: mark.level, radiant: mark.radiant, mode: "set" } });
  write(next);
}

export function chooseStars(id: string, mark: StarMark): void {
  const wanted = mark.level > 0 || mark.radiant;
  if (wanted && !(id in readFound())) setFound(id, "critter", true);
  setStars(id, mark);
}

export function nextLevel(level: StarLevel): StarLevel {
  return ((level + 1) % (MAX_STAR_LEVEL + 1)) as StarLevel;
}

export function flipRadiant(mark: StarMark): StarMark {
  return { level: mark.level, radiant: !mark.radiant };
}

export function stepStars(mark: StarMark): StarMark {
  return { level: nextLevel(mark.level), radiant: mark.radiant };
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(STARS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(STARS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const serverSnapshot = () => EMPTY;

export function useStarMap(): StarMap {
  return useSyncExternalStore(subscribe, readStars, serverSnapshot);
}

export function useStars(id: string): { mark: StarMark; set: (mark: StarMark) => void } {
  const mark = useStarMap()[id] ?? NONE;
  const set = useCallback((next: StarMark) => chooseStars(id, next), [id]);
  return { mark, set };
}

export interface StarTally {
  found: number;
  threeStars: number;
  radiant: number;
}

export function tallyStars(
  ids: readonly string[],
  found: Readonly<Record<string, unknown>>,
  stars: StarMap,
): StarTally {
  const marked = ids.filter((id) => id in found);
  return {
    found: marked.length,
    threeStars: marked.filter((id) => (stars[id]?.level ?? 0) >= MAX_STAR_LEVEL).length,
    radiant: marked.filter((id) => stars[id]?.radiant).length,
  };
}

export function useStarTally(ids: readonly string[], found: Readonly<Record<string, unknown>>): StarTally {
  const stars = useStarMap();
  return useMemo(() => tallyStars(ids, found, stars), [ids, found, stars]);
}
