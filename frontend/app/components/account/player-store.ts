import { useSyncExternalStore } from "react";
import {
  EMPTY_PLAYER,
  playerIsEmpty,
  readPlayerProfile,
  samePlayer,
  type PlayerProfile,
} from "@/lib/player-profile";

export const PLAYER_STORAGE_KEY = "mp-player";
export const PLAYER_EVENT = "mp-player-change";

let cachedRaw: string | null | undefined;
let cached: PlayerProfile = EMPTY_PLAYER;

function parse(raw: string | null): PlayerProfile {
  if (!raw) return EMPTY_PLAYER;
  try {
    return readPlayerProfile(JSON.parse(raw));
  } catch {
    return EMPTY_PLAYER;
  }
}

export function readPlayer(): PlayerProfile {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(PLAYER_STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

export function setPlayer(next: PlayerProfile | null | undefined): void {
  const player = readPlayerProfile(next);
  if (samePlayer(player, readPlayer())) return;
  const raw = playerIsEmpty(player) ? null : JSON.stringify(player);
  try {
    if (raw) window.localStorage.setItem(PLAYER_STORAGE_KEY, raw);
    else window.localStorage.removeItem(PLAYER_STORAGE_KEY);
  } catch {
    cachedRaw = raw;
    cached = player;
  }
  window.dispatchEvent(new Event(PLAYER_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(PLAYER_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PLAYER_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function usePlayer(): PlayerProfile {
  return useSyncExternalStore(subscribe, readPlayer, () => EMPTY_PLAYER);
}
