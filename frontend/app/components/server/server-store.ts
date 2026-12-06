import { useSyncExternalStore } from "react";
import {
  DEFAULT_SERVER,
  guessServer,
  isServer,
  resetHourUtc,
  type GameServer,
} from "@/lib/daily-reset";

const SERVER_KEY = "mp-server";
export const SERVER_EVENT = "mp-server-change";

export function readServer(): GameServer {
  try {
    const saved = window.localStorage.getItem(SERVER_KEY);
    if (isServer(saved)) return saved;
  } catch {
  }
  return guessServer(-new Date().getTimezoneOffset() / 60);
}

export function setServer(server: GameServer): void {
  try {
    window.localStorage.setItem(SERVER_KEY, server);
  } catch {
  }
  window.dispatchEvent(new Event(SERVER_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(SERVER_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SERVER_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useServer(): GameServer {
  return useSyncExternalStore(subscribe, readServer, () => DEFAULT_SERVER);
}

export function useResetHour(): number {
  return resetHourUtc(useServer());
}

export function readResetHour(): number {
  return resetHourUtc(readServer());
}
