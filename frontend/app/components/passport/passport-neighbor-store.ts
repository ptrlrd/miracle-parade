import { useSyncExternalStore } from "react";
import {
  NEIGHBOR_PORTRAIT_KEY,
  parseStoredPortrait,
  serializeStoredPortrait,
  type NeighborPortrait,
  type StoredPortrait,
} from "@/lib/passport-neighbor";

const EVENT = "mp-passport-neighbor-change";

let cache: { raw: string | null; value: StoredPortrait | null } = { raw: null, value: null };

export function readStoredPortrait(): StoredPortrait | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(NEIGHBOR_PORTRAIT_KEY);
  } catch {
    return cache.value;
  }
  if (raw === cache.raw) return cache.value;
  cache = { raw, value: parseStoredPortrait(raw) };
  return cache.value;
}

function write(portrait: StoredPortrait | null): boolean {
  try {
    if (portrait) window.localStorage.setItem(NEIGHBOR_PORTRAIT_KEY, serializeStoredPortrait(portrait));
    else window.localStorage.removeItem(NEIGHBOR_PORTRAIT_KEY);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVENT));
  return true;
}

export function keepPortrait(portrait: NeighborPortrait): boolean {
  return write({ ...portrait, on: true });
}

export function switchPortrait(on: boolean): boolean {
  const stored = readStoredPortrait();
  return stored ? write({ ...stored, on }) : false;
}

export function forgetPortrait(): boolean {
  return write(null);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

let usedName: string | null = null;
const usedListeners = new Set<() => void>();

export function announcePortraitUsed(name: string): void {
  usedName = name;
  for (const listener of usedListeners) listener();
}

function subscribeUsed(onChange: () => void): () => void {
  usedListeners.add(onChange);
  return () => usedListeners.delete(onChange);
}

export function usePortraitUsed(): string | null {
  return useSyncExternalStore(
    subscribeUsed,
    () => usedName,
    () => null,
  );
}

export function useStoredPortrait(): StoredPortrait | null {
  return useSyncExternalStore(subscribe, readStoredPortrait, () => null);
}
