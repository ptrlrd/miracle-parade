import { useSyncExternalStore } from "react";

export const PLANET_STORAGE_KEY = "mp-planet";
const PLANET_EVENT = "mp-planet-change";

export function readMyPlanet(): string {
  try {
    return window.localStorage.getItem(PLANET_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setMyPlanet(id: string): void {
  try {
    if (id) window.localStorage.setItem(PLANET_STORAGE_KEY, id);
    else window.localStorage.removeItem(PLANET_STORAGE_KEY);
  } catch {
  }
  window.dispatchEvent(new Event(PLANET_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(PLANET_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PLANET_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useMyPlanet(): string {
  return useSyncExternalStore(subscribe, readMyPlanet, () => "");
}
