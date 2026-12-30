import { useSyncExternalStore } from "react";
import { useDressRoster } from "@/app/components/character/dress-roster-context";
import type { DressCharacter } from "@/lib/dress-characters";
import {
  NEIGHBOR_PORTRAIT_KEY,
  parseStoredPortrait,
  serializeStoredPortrait,
  type NeighborPortrait,
  type StoredPortrait,
} from "@/lib/passport-neighbor";

const EVENT = "mp-passport-neighbor-change";

type Offered = readonly DressCharacter[];

let cache: { raw: string | null; offered: Offered | null; value: StoredPortrait | null } = {
  raw: null,
  offered: null,
  value: null,
};

export function readStoredPortrait(offered: Offered): StoredPortrait | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(NEIGHBOR_PORTRAIT_KEY);
  } catch {
    return cache.value;
  }
  if (raw === cache.raw && offered === cache.offered) return cache.value;
  cache = { raw, offered, value: parseStoredPortrait(raw, offered) };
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

export function switchPortrait(on: boolean, offered: Offered): boolean {
  const stored = readStoredPortrait(offered);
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
  const offered = useDressRoster();
  return useSyncExternalStore(
    subscribe,
    () => readStoredPortrait(offered),
    () => null,
  );
}
