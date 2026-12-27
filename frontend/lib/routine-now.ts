import type { DataCell } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Locale, Localized } from "@/types/game-data";

const SHOWN_AT_ONCE = 3;
const MOST_OFTEN_FIRST = ["Very often", "Often", "Sometimes", "Rarely"];

export type TimeWindow = [from: number, to: number];

export interface Habit {
  activity: string;
  windows: TimeWindow[];
}

export interface RoutineMoment {
  set: boolean;
  activities: string[];
}

export function windowsOf(hours: string): TimeWindow[] {
  return [...hours.matchAll(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/g)].map((match) => [
    Number(match[1]) + Number(match[2]) / 60,
    Number(match[3]) + Number(match[4]) / 60,
  ]);
}

const words = (cell: DataCell): Localized | undefined =>
  typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : undefined;

function howOften(cell: DataCell): number {
  const at = MOST_OFTEN_FIRST.indexOf(words(cell)?.eng ?? "");
  return at < 0 ? MOST_OFTEN_FIRST.length : at;
}

export function habits(rows: readonly Record<string, DataCell>[], locale: Locale): Habit[] {
  return [...rows]
    .sort((a, b) => howOften(a.close) - howOften(b.close) || howOften(a.early) - howOften(b.early))
    .map((row) => ({
      activity: localize(words(row.activity), locale),
      windows: windowsOf(words(row.hours)?.eng ?? ""),
    }))
    .filter((habit) => habit.activity !== "");
}

const covers = ([from, to]: TimeWindow, hour: number) =>
  from <= to ? hour >= from && hour < to : hour >= from || hour < to;

export function routineAt(all: readonly Habit[], hour: number): RoutineMoment | null {
  const names = (list: readonly Habit[]) => list.slice(0, SHOWN_AT_ONCE).map((habit) => habit.activity);
  const now = names(all.filter((habit) => habit.windows.some((window) => covers(window, hour))));
  if (now.length > 0) return { set: true, activities: now };
  const anyTime = names(all.filter((habit) => habit.windows.length === 0));
  return anyTime.length > 0 ? { set: false, activities: anyTime } : null;
}
