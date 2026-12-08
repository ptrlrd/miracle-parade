import { useSyncExternalStore } from "react";
import {
  EMPTY_LOG,
  EMPTY_TRACKER,
  MAX_HELD,
  parseTracker,
  type CallLog,
  type Tracker,
} from "@/lib/starsea-call";

export const CALLS_STORAGE_KEY = "mp-starsea-call";
export const CALLS_EVENT = "mp-starsea-call-change";

let cachedRaw: string | null | undefined;
let cached: Tracker = EMPTY_TRACKER;

export function readTracker(): Tracker {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(CALLS_STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseTracker(raw);
  }
  return cached;
}

function writeTracker(next: Tracker): void {
  const raw = JSON.stringify(next);
  cached = next;
  try {
    window.localStorage.setItem(CALLS_STORAGE_KEY, raw);
    cachedRaw = raw;
  } catch {
    cachedRaw = undefined;
  }
  window.dispatchEvent(new Event(CALLS_EVENT));
}

export function changeLog(poolId: string, update: (log: CallLog) => CallLog): void {
  const tracker = readTracker();
  const current = tracker.pools[poolId] ?? EMPTY_LOG;
  const next = update(current);
  if (next === current) return;
  writeTracker({ ...tracker, pools: { ...tracker.pools, [poolId]: next } });
}

export function setHeld(currencyKey: string, amount: number): void {
  const tracker = readTracker();
  const held = Math.min(MAX_HELD, Math.max(0, Math.floor(amount)));
  if ((tracker.held[currencyKey] ?? 0) === held) return;
  writeTracker({ ...tracker, held: { ...tracker.held, [currencyKey]: held } });
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CALLS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CALLS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useTracker(): Tracker {
  return useSyncExternalStore(subscribe, readTracker, () => EMPTY_TRACKER);
}
