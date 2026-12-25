import { useSyncExternalStore } from "react";
import { readResetHour } from "@/app/components/server/server-store";
import { gameDay } from "@/lib/daily-reset";

export const DAILY_STORAGE_KEY = "mp-daily";
export const DAILY_EVENT = "mp-daily-change";
export const MAX_CUSTOM = 20;
export const MAX_DONE = 80;
export const MAX_TASK_LENGTH = 60;
const MAX_OTHER_DAYS = 3;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface DayTicks {
  day: string;
  done: string[];
}

export interface DailyState extends DayTicks {
  custom: string[];
  otherDays?: DayTicks[];
}

const EMPTY: DailyState = Object.freeze({ day: "", done: [], custom: [] }) as DailyState;
let cachedRaw: string | null | undefined;
let cached: DailyState = EMPTY;

function strings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item !== "").slice(0, limit);
}

function asDay(value: unknown): DayTicks {
  const { day, done } = (value && typeof value === "object" ? value : {}) as Partial<DayTicks>;
  return { day: typeof day === "string" && DAY.test(day) ? day : "", done: strings(done, MAX_DONE) };
}

function shaped([first, ...others]: DayTicks[], custom: string[]): DailyState {
  const dated = others.filter(({ day }) => day);
  const newest = dated.map(({ day }) => day).sort().slice(-MAX_OTHER_DAYS);
  const kept = dated.filter(({ day }) => newest.includes(day));
  return { ...first, custom, ...(kept.length > 0 ? { otherDays: kept } : {}) };
}

export function daysOf({ day, done, otherDays = [] }: DailyState): DayTicks[] {
  return [{ day, done }, ...otherDays];
}

export function ticksOn(state: DailyState, day: string): string[] {
  return daysOf(state).find((each) => each.day === day)?.done ?? [];
}

export function withTicks(state: DailyState, day: string, done: string[]): DailyState {
  return shaped([{ day, done }, ...daysOf(state).filter((each) => each.day !== day)], state.custom);
}

export function asDaily(value: unknown): DailyState {
  if (!value || typeof value !== "object") return EMPTY;
  const data = value as Partial<DailyState>;
  const others: unknown[] = Array.isArray(data.otherDays) ? data.otherDays : [];
  return shaped([data, ...others].map(asDay), strings(data.custom, MAX_CUSTOM));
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
  return ticksOn(state, gameDay(nowMs, resetHour));
}

export function toggleTask(id: string, nowMs: number): void {
  const state = readDaily();
  const resetHour = readResetHour();
  const done = doneToday(state, nowMs, resetHour);
  const next = done.includes(id) ? done.filter((other) => other !== id) : [...done, id];
  writeDaily(withTicks(state, gameDay(nowMs, resetHour), next));
}

export function addCustomTask(text: string): void {
  const state = readDaily();
  const task = text.trim().slice(0, MAX_TASK_LENGTH);
  if (!task || state.custom.includes(task) || state.custom.length >= MAX_CUSTOM) return;
  writeDaily({ ...state, custom: [...state.custom, task] });
}

export function removeCustomTask(task: string): void {
  const state = readDaily();
  const days = daysOf(state).map(({ day, done }) => ({ day, done: done.filter((id) => id !== customId(task)) }));
  writeDaily(shaped(days, state.custom.filter((other) => other !== task)));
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
