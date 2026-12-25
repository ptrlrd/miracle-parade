import { useSyncExternalStore } from "react";

const CLOSED_KEY = "mp-daily-later-closed";
const CHANGE_EVENT = "mp-daily-later-change";

let closed = false;

function readClosed(): boolean {
  try {
    closed = window.localStorage.getItem(CLOSED_KEY) === "1";
  } catch {
  }
  return closed;
}

export function setLaterClosed(next: boolean): void {
  closed = next;
  try {
    if (next) window.localStorage.setItem(CLOSED_KEY, "1");
    else window.localStorage.removeItem(CLOSED_KEY);
  } catch {
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useLaterClosed(): boolean {
  return useSyncExternalStore(subscribe, readClosed, () => false);
}
