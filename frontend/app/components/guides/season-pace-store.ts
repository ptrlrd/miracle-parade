import { useSyncExternalStore } from "react";
import { parseChoices, SEASON_PACE_KEY, type PaceChoices } from "@/lib/season-pace";

const PACE_EVENT = "mp-season-pace-change";

let kept: string | null = null;
let blocked = false;
let cachedRaw: string | null | undefined;
let cached: PaceChoices | null = null;

function savedText(): string | null {
  if (blocked) return kept;
  try {
    return window.localStorage.getItem(SEASON_PACE_KEY);
  } catch {
    blocked = true;
    return kept;
  }
}

export function readPace(): PaceChoices | null {
  const raw = savedText();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseChoices(raw);
  }
  return cached;
}

export function writePace(next: PaceChoices | null): void {
  kept = next ? JSON.stringify(next) : null;
  if (!blocked) {
    try {
      if (kept === null) window.localStorage.removeItem(SEASON_PACE_KEY);
      else window.localStorage.setItem(SEASON_PACE_KEY, kept);
    } catch {
      blocked = true;
    }
  }
  window.dispatchEvent(new Event(PACE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(PACE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PACE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function usePace(): PaceChoices | null {
  return useSyncExternalStore(subscribe, readPace, () => null);
}
