import { useSyncExternalStore } from "react";

export const MEMO_PROGRESS_KEY = "mp-memo-done";
const MEMO_PROGRESS_EVENT = "mp-memo-progress-change";
const EMPTY: ReadonlySet<string> = new Set();

let cachedRaw: string | null | undefined;
let cached: ReadonlySet<string> = EMPTY;

function parse(raw: string | null): ReadonlySet<string> {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return EMPTY;
    return new Set(
      data.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return EMPTY;
  }
}

function snapshot(): ReadonlySet<string> {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(MEMO_PROGRESS_KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(MEMO_PROGRESS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(MEMO_PROGRESS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function readMemoProgress(): ReadonlySet<string> {
  return snapshot();
}

export function useMemoProgress(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

function noSubscribe(): () => void {
  return () => undefined;
}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

export function saveMemoProgress(done: ReadonlySet<string>): void {
  const raw = done.size === 0 ? null : JSON.stringify([...done]);
  try {
    if (raw === null) window.localStorage.removeItem(MEMO_PROGRESS_KEY);
    else window.localStorage.setItem(MEMO_PROGRESS_KEY, raw);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(MEMO_PROGRESS_EVENT));
}
