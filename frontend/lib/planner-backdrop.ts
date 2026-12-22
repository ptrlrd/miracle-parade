import { useCallback, useSyncExternalStore } from "react";

export const PLANNER_BACKDROPS = ["soft", "night", "meadow", "sunset", "sky", "paper", "white"] as const;
export type PlannerBackdrop = (typeof PLANNER_BACKDROPS)[number];

export const DEFAULT_BACKDROP: PlannerBackdrop = "soft";
export const BACKDROP_STORAGE_KEY = "mp-planner-backdrop";
export const BACKDROP_PARAM = "bg";

export function isBackdrop(value: unknown): value is PlannerBackdrop {
  return typeof value === "string" && (PLANNER_BACKDROPS as readonly string[]).includes(value);
}

export function backdropClass(id: PlannerBackdrop): string {
  return `backdrop-${id}`;
}

export function backdropFromSearch(search: string): PlannerBackdrop | null {
  const value = new URLSearchParams(search).get(BACKDROP_PARAM);
  return isBackdrop(value) ? value : null;
}

export function writeBackdropParam(params: URLSearchParams, choice: PlannerBackdrop | null): void {
  if (choice === null) params.delete(BACKDROP_PARAM);
  else params.set(BACKDROP_PARAM, choice);
}

export function readBackdrop(): PlannerBackdrop | null {
  try {
    const stored = window.localStorage.getItem(BACKDROP_STORAGE_KEY);
    return isBackdrop(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function writeBackdrop(id: PlannerBackdrop): void {
  try {
    window.localStorage.setItem(BACKDROP_STORAGE_KEY, id);
  } catch {
    return;
  }
}

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useStoredBackdrop(): [PlannerBackdrop | null, (id: PlannerBackdrop) => void] {
  const stored = useSyncExternalStore(subscribe, readBackdrop, () => null);
  const choose = useCallback((id: PlannerBackdrop) => {
    writeBackdrop(id);
    listeners.forEach((listener) => listener());
  }, []);
  return [stored, choose];
}

export function chosenBackdrop(
  picked: PlannerBackdrop | null,
  linked: PlannerBackdrop | null,
  stored: PlannerBackdrop | null,
): PlannerBackdrop | null {
  return picked ?? linked ?? stored;
}

export function shownBackdrop(chosen: PlannerBackdrop | null): PlannerBackdrop {
  return chosen ?? DEFAULT_BACKDROP;
}
