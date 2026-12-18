import type { ArtSource } from "@/lib/placeholder-art";
import type { GalleryKind, HourRange, Season, Weather } from "@/types/game-data";
import { SEASONS, WEATHERS } from "@/types/game-data";

export interface TodayRule {
  places: string[];
  seasons?: Season[];
  hours?: HourRange[];
  weather?: Weather[];
}

export interface TodayEntry {
  art: ArtSource;
  kind: GalleryKind;
  slug: string;
  name: string;
  catalogNo: number;
  rarity?: number | null;
  price?: number | null;
  rules: TodayRule[];
}

export interface TodayNeighbor {
  art: ArtSource;
  slug: string;
  name: string;
  birthday: { month: number; day: number };
  loves: { name: string; href: string }[];
}

export interface PlanetConditions {
  season: Season;
  hour: number;
  weather: Weather;
}

export interface StoredConditions {
  season: Season | null;
  hour: number | null;
  weather: Weather | null;
}

export const TODAY_STORAGE_KEY = "mp-today";
export const EMPTY_CONDITIONS: StoredConditions = { season: null, hour: null, weather: null };

export function parseStoredConditions(raw: string | null): StoredConditions {
  if (!raw) return EMPTY_CONDITIONS;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return EMPTY_CONDITIONS;
    const { season, hour, weather } = data as Record<string, unknown>;
    return {
      season: SEASONS.includes(season as Season) ? (season as Season) : null,
      hour:
        typeof hour === "number" && Number.isInteger(hour) && hour >= 0 && hour < 24 ? hour : null,
      weather: WEATHERS.includes(weather as Weather) ? (weather as Weather) : null,
    };
  } catch {
    return EMPTY_CONDITIONS;
  }
}

export function seasonForMonth(month: number): Season {
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

export function isDaytime(hour: number): boolean {
  return hour >= 5 && hour < 19;
}

export function hourInRange(hour: number, [start, end]: HourRange): boolean {
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end;
}

export function ruleMatches(rule: TodayRule, now: PlanetConditions): boolean {
  if (rule.seasons?.length && !rule.seasons.includes(now.season)) return false;
  if (rule.hours?.length && !rule.hours.some((range) => hourInRange(now.hour, range))) return false;
  if (rule.weather?.length && !rule.weather.includes(now.weather)) return false;
  return true;
}

export interface OutNow<E extends { rules: TodayRule[] } = TodayEntry> {
  entry: E;
  places: string[];
}

export function outNow<E extends { rules: TodayRule[] }>(
  entries: readonly E[],
  now: PlanetConditions,
): OutNow<E>[] {
  const out: OutNow<E>[] = [];
  for (const entry of entries) {
    const places = new Set<string>();
    for (const rule of entry.rules) {
      if (!ruleMatches(rule, now)) continue;
      for (const place of rule.places) places.add(place);
    }
    if (places.size > 0) out.push({ entry, places: [...places] });
  }
  return out;
}

export const CARD_ROW = 5;

export type TodayCardEntry = Pick<TodayEntry, "art" | "kind" | "slug" | "name" | "rules">;

export interface TodayCardData {
  entries: TodayCardEntry[];
  counts: number[];
}

export function conditionIndex({ season, hour, weather }: PlanetConditions): number {
  return (SEASONS.indexOf(season) * 24 + hour) * WEATHERS.length + WEATHERS.indexOf(weather);
}

export function todayCardData(entries: readonly TodayEntry[]): TodayCardData {
  const counts: number[] = new Array(SEASONS.length * 24 * WEATHERS.length).fill(0);
  const shown = new Set<TodayEntry>();
  for (const season of SEASONS) {
    for (let hour = 0; hour < 24; hour++) {
      for (const weather of WEATHERS) {
        const now = { season, hour, weather };
        const out = outNow(entries, now);
        counts[conditionIndex(now)] = out.length;
        for (const { entry } of out.slice(0, CARD_ROW)) shown.add(entry);
      }
    }
  }
  return {
    entries: entries
      .filter((entry) => shown.has(entry))
      .map(({ art, kind, slug, name, rules }) => ({ art, kind, slug, name, rules })),
    counts,
  };
}

export function daysUntilBirthday(
  today: { year: number; month: number; day: number },
  birthday: { month: number; day: number },
): number {
  const from = Date.UTC(today.year, today.month - 1, today.day);
  let to = Date.UTC(today.year, birthday.month - 1, birthday.day);
  if (to < from) to = Date.UTC(today.year + 1, birthday.month - 1, birthday.day);
  return Math.round((to - from) / 86_400_000);
}

export const BIRTHDAY_WINDOW_DAYS = 28;

export interface UpcomingBirthday {
  neighbor: TodayNeighbor;
  days: number;
}

export function birthdayOutlook(
  neighbors: readonly TodayNeighbor[],
  today: { year: number; month: number; day: number },
  windowDays = BIRTHDAY_WINDOW_DAYS,
): { soon: UpcomingBirthday[]; later: UpcomingBirthday | null } {
  const all = neighbors
    .map((neighbor) => ({ neighbor, days: daysUntilBirthday(today, neighbor.birthday) }))
    .sort((a, b) => a.days - b.days);
  const soon = all.filter((entry) => entry.days <= windowDays);
  return { soon, later: all[soon.length] ?? null };
}

export function birthdayDate(birthday: { month: number; day: number }): Date {
  return new Date(Date.UTC(2024, birthday.month - 1, birthday.day));
}

export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}
