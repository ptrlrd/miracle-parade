import { useSyncExternalStore } from "react";
import { readLook, type Look } from "@/lib/character";

export const CHARACTER_STORAGE_KEY = "mp-character";
export const CHARACTER_EVENT = "mp-character-change";

let cachedRaw: string | null | undefined;
let cached: Look | null = null;

function parse(raw: string | null): Look | null {
  if (!raw) return null;
  try {
    return readLook(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function readCharacter(): Look | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(CHARACTER_STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

export function setCharacter(next: Look | null): void {
  const look = next ? readLook(next) : null;
  const raw = look ? JSON.stringify(look) : null;
  const before = readCharacter();
  if ((before ? JSON.stringify(before) : null) === raw) return;
  try {
    if (raw) window.localStorage.setItem(CHARACTER_STORAGE_KEY, raw);
    else window.localStorage.removeItem(CHARACTER_STORAGE_KEY);
  } catch {
    cachedRaw = raw;
    cached = look;
  }
  window.dispatchEvent(new Event(CHARACTER_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHARACTER_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHARACTER_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useCharacter(): Look | null {
  return useSyncExternalStore(subscribe, readCharacter, () => null);
}
