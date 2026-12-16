import { useSyncExternalStore } from "react";
import {
  parseSavedLooks,
  SAVED_LOOKS_KEY,
  serializeSavedLooks,
  type SavedLook,
} from "@/lib/saved-looks";

const EVENT = "mp-studio-looks-change";
const NONE: SavedLook[] = [];

let cachedRaw: string | null | undefined;
let cached: SavedLook[] = NONE;

export function readSavedLooks(): SavedLook[] {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(SAVED_LOOKS_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseSavedLooks(raw);
  }
  return cached;
}

export function writeSavedLooks(looks: readonly SavedLook[]): boolean {
  const raw = serializeSavedLooks(looks);
  try {
    if (looks.length > 0) window.localStorage.setItem(SAVED_LOOKS_KEY, raw);
    else window.localStorage.removeItem(SAVED_LOOKS_KEY);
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

export function useSavedLooks(): SavedLook[] {
  return useSyncExternalStore(subscribe, readSavedLooks, () => NONE);
}
