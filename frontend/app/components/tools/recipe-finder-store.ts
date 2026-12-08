import { useSyncExternalStore } from "react";
import { EMPTY_FINDER, parseFinderState, type FinderState } from "@/lib/recipe-finder";

export const FINDER_STORAGE_KEY = "mp-recipe-finder";
export const FINDER_EVENT = "mp-recipe-finder-change";

let cachedRaw: string | null | undefined;
let cached: FinderState = EMPTY_FINDER;

export function readFinder(): FinderState {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(FINDER_STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseFinderState(raw);
  }
  return cached;
}

export function changeFinder(update: (current: FinderState) => Partial<FinderState>): void {
  const current = readFinder();
  const next = { ...current, ...update(current) };
  const raw = JSON.stringify(next);
  cached = next;
  try {
    window.localStorage.setItem(FINDER_STORAGE_KEY, raw);
    cachedRaw = raw;
  } catch {
    cachedRaw = undefined;
  }
  window.dispatchEvent(new Event(FINDER_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(FINDER_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FINDER_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useFinder(): FinderState {
  return useSyncExternalStore(subscribe, readFinder, () => EMPTY_FINDER);
}
