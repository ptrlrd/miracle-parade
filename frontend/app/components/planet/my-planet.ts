import { useSyncExternalStore } from "react";

export const PLANET_STORAGE_KEY = "mp-planet";
export const PLANET_NAME_KEY = "mp-planet-name";
export const PLANET_NAME_MAX = 40;
export const PLANET_EVENT = "mp-planet-change";

export function readMyPlanet(): string {
  try {
    return window.localStorage.getItem(PLANET_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setMyPlanet(id: string): void {
  if (id === readMyPlanet()) return;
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

export function readPlanetName(): string {
  try {
    return window.localStorage.getItem(PLANET_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setPlanetName(name: string): void {
  const next = name.slice(0, PLANET_NAME_MAX);
  if (next === readPlanetName()) return;
  try {
    if (next) window.localStorage.setItem(PLANET_NAME_KEY, next);
    else window.localStorage.removeItem(PLANET_NAME_KEY);
  } catch {
  }
  window.dispatchEvent(new Event(PLANET_EVENT));
}

export function usePlanetName(): string {
  return useSyncExternalStore(subscribe, readPlanetName, () => "");
}

export const PLANET_NOTE_KEY = "mp-planet-note-hidden";

function readNoteHidden(): boolean {
  try {
    return window.localStorage.getItem(PLANET_NOTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function hidePlanetNote(): void {
  try {
    window.localStorage.setItem(PLANET_NOTE_KEY, "1");
  } catch {
  }
  window.dispatchEvent(new Event(PLANET_EVENT));
}

export function usePlanetNoteHidden(): boolean {
  return useSyncExternalStore(subscribe, readNoteHidden, () => false);
}
