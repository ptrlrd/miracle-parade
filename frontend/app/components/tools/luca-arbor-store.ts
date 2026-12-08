import { useSyncExternalStore } from "react";
import { EMPTY_ARBOR, parseArborState, type ArborState } from "@/lib/luca-arbor";

export const ARBOR_STORAGE_KEY = "mp-luca-arbor";
export const ARBOR_EVENT = "mp-luca-arbor-change";

let cachedRaw: string | null | undefined;
let cached: ArborState = EMPTY_ARBOR;

export function readArbor(): ArborState {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(ARBOR_STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseArborState(raw);
  }
  return cached;
}

export function changeArbor(update: Partial<ArborState>): void {
  const next = { ...readArbor(), ...update };
  const raw = JSON.stringify(next);
  cached = next;
  try {
    window.localStorage.setItem(ARBOR_STORAGE_KEY, raw);
    cachedRaw = raw;
  } catch {
    cachedRaw = undefined;
  }
  window.dispatchEvent(new Event(ARBOR_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(ARBOR_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(ARBOR_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useArbor(): ArborState {
  return useSyncExternalStore(subscribe, readArbor, () => EMPTY_ARBOR);
}
