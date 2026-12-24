import { useSyncExternalStore } from "react";
import { parseSavedLooks, serializeSavedLooks, type SavedLook } from "@/lib/saved-looks";

const EVENT = "mp-studio-looks-change";
const NONE: SavedLook[] = [];

const cache = new Map<string, { raw: string | null; looks: SavedLook[] }>();

export function readSavedLooks(key: string): SavedLook[] {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return cache.get(key)?.looks ?? NONE;
  }
  const known = cache.get(key);
  if (known && known.raw === raw) return known.looks;
  const looks = parseSavedLooks(raw);
  cache.set(key, { raw, looks });
  return looks;
}

export function writeSavedLooks(looks: readonly SavedLook[], key: string): boolean {
  const raw = serializeSavedLooks(looks);
  try {
    if (looks.length > 0) window.localStorage.setItem(key, raw);
    else window.localStorage.removeItem(key);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVENT));
  return true;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useSavedLooks(key: string): SavedLook[] {
  return useSyncExternalStore(
    subscribe,
    () => readSavedLooks(key),
    () => NONE,
  );
}
