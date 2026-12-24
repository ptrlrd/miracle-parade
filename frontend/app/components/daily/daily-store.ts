import { useSyncExternalStore } from "react";
import { readResetHour } from "@/app/components/server/server-store";
import { gameDay } from "@/lib/daily-reset";

export const DAILY_STORAGE_KEY = "mp-daily";
export const DAILY_EVENT = "mp-daily-change";
export const MAX_CUSTOM = 20;
export const MAX_TASK_LENGTH = 60;

export interface DailyState {
  day: string;
  done: string[];
  custom: string[];
}

const EMPTY: DailyState = Object.freeze({ day: "", done: [], custom: [] }) as DailyState;
let cachedRaw: string | null | undefined;
let cached: DailyState = EMPTY;

function strings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item !== "").slice(0, limit);
}

export function asDaily(value: unknown): DailyState {
  if (!value || typeof value !== "object") return EMPTY;
  const data = value as Partial<DailyState>;
  return {
    day: typeof data.day === "string" ? data.day : "",
    done: strings(data.done, 80),
    custom: strings(data.custom, MAX_CUSTOM),
  };
}

export function parseDaily(raw: string | null): DailyState {
  if (!raw) return EMPTY;
  try {
    return asDaily(JSON.parse(raw));
  } catch {
    return EMPTY;
  }
}

export function readDaily(): DailyState {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
  } catch {
    return cached;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseDaily(raw);
  }
  return cached;
}

export function writeDaily(next: DailyState): void {
  const raw = JSON.stringify(next);
  if (raw === JSON.stringify(readDaily())) return;
  cached = next;
  try {
    window.localStorage.setItem(DAILY_STORAGE_KEY, raw);
    cachedRaw = raw;
  } catch {
    cachedRaw = undefined;
  }
  window.dispatchEvent(new Event(DAILY_EVENT));
}

export function doneToday(state: DailyState, nowMs: number, resetHour?: number): string[] {
  return state.day === gameDay(nowMs, resetHour) ? state.done : [];
}

export function toggleTask(id: string, nowMs: number): void {
  const state = readDaily();
  const resetHour = readResetHour();
  const done = doneToday(state, nowMs, resetHour);
  writeDaily({
    ...state,
    day: gameDay(nowMs, resetHour),
    done: done.includes(id) ? done.filter((other) => other !== id) : [...done, id],
  });
}

export function addCustomTask(text: string): void {
  const state = readDaily();
  const task = text.trim().slice(0, MAX_TASK_LENGTH);
  if (!task || state.custom.includes(task) || state.custom.length >= MAX_CUSTOM) return;
  writeDaily({ ...state, custom: [...state.custom, task] });
}

export function removeCustomTask(task: string): void {
  const state = readDaily();
  writeDaily({
    ...state,
    custom: state.custom.filter((other) => other !== task),
    done: state.done.filter((id) => id !== customId(task)),
  });
}

export function customId(task: string): string {
  return `custom:${task}`;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(DAILY_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(DAILY_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useDaily(): DailyState {
  return useSyncExternalStore(subscribe, readDaily, () => EMPTY);
}
