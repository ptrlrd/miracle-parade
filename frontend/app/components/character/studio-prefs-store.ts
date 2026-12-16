import { useSyncExternalStore } from "react";

export const STUDIO_PREFS_KEY = "mp-studio-prefs";
const EVENT = "mp-studio-prefs-change";

export type StudioQuality = "auto" | "hd" | "lite";
export type SetFeatures = "set" | "mine";
export const BACKDROPS = ["glow", "meadow", "night", "paper"] as const;
export type Backdrop = (typeof BACKDROPS)[number];

export interface StudioPrefs {
  quality: StudioQuality;
  setFeatures: SetFeatures;
  backdrop: Backdrop;
  autoRotate: boolean | null;
}

export const DEFAULT_PREFS: StudioPrefs = {
  quality: "auto",
  setFeatures: "mine",
  backdrop: "glow",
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
  if (typeof data !== "object" || data === null || (data as { v?: unknown }).v !== 1) return DEFAULT_PREFS;
  const value = data as Record<string, unknown>;
  return {
    quality: value.quality === "hd" || value.quality === "lite" ? value.quality : "auto",
    setFeatures: value.setFeatures === "set" ? "set" : "mine",
    backdrop: BACKDROPS.includes(value.backdrop as Backdrop) ? (value.backdrop as Backdrop) : "glow",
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
  const raw = JSON.stringify({ v: 1, ...next });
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
