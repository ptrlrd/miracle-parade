import { useSyncExternalStore } from "react";
import { isBackground, type BackgroundId } from "@/lib/studio-backgrounds";

export const STUDIO_PREFS_KEY = "mp-studio-prefs";
const EVENT = "mp-studio-prefs-change";

export type StudioQuality = "auto" | "hd" | "lite";
export type SetFeatures = "set" | "mine";
const VERSION = 2;
const OLD_DEFAULT = "glow";

export interface StudioPrefs {
  quality: StudioQuality;
  setFeatures: SetFeatures;
  background: BackgroundId | null;
  autoRotate: boolean | null;
}

export const DEFAULT_PREFS: StudioPrefs = {
  quality: "auto",
  setFeatures: "mine",
  background: null,
  autoRotate: null,
};

export function parsePrefs(raw: string | null): StudioPrefs {
  if (!raw) return DEFAULT_PREFS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_PREFS;
  }
  if (typeof data !== "object" || data === null) return DEFAULT_PREFS;
  const value = data as Record<string, unknown>;
  if (value.v !== 1 && value.v !== VERSION) return DEFAULT_PREFS;
  const background = value.v === 1 ? (value.backdrop === OLD_DEFAULT ? null : value.backdrop) : value.background;
  return {
    quality: value.quality === "hd" || value.quality === "lite" ? value.quality : "auto",
    setFeatures: value.setFeatures === "set" ? "set" : "mine",
    background: isBackground(background) ? background : null,
    autoRotate: typeof value.autoRotate === "boolean" ? value.autoRotate : null,
  };
}

let cachedRaw: string | null | undefined;
let cached: StudioPrefs = DEFAULT_PREFS;

export function readPrefs(): StudioPrefs {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STUDIO_PREFS_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parsePrefs(raw);
  }
  return cached;
}

export function updatePrefs(change: Partial<StudioPrefs>): void {
  const next = { ...readPrefs(), ...change };
  const raw = JSON.stringify({ v: VERSION, ...next });
  try {
    window.localStorage.setItem(STUDIO_PREFS_KEY, raw);
  } catch {
    cachedRaw = raw;
    cached = next;
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useStudioPrefs(): StudioPrefs {
  return useSyncExternalStore(subscribe, readPrefs, () => DEFAULT_PREFS);
}
