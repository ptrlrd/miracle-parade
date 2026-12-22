import { useSyncExternalStore } from "react";

export const POOL_PREF_KEY = "mp-starsea-call-pool";
const POOL_PREF_EVENT = "mp-starsea-call-pool-change";

function read(): string {
  try {
    return (window.localStorage.getItem(POOL_PREF_KEY) ?? "").slice(0, 40);
  } catch {
    return "";
  }
}

export function savePoolPref(slug: string): void {
  try {
    window.localStorage.setItem(POOL_PREF_KEY, slug);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(POOL_PREF_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(POOL_PREF_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(POOL_PREF_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function usePoolPref(): string {
  return useSyncExternalStore(subscribe, read, () => "");
}
