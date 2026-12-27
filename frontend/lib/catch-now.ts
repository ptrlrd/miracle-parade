import {
  hourInRange,
  ruleMatches,
  type PlanetConditions,
  type TodayEntry,
  type TodayRule,
} from "@/app/components/home/today";
import type { HourRange } from "@/types/game-data";

export const CATCH_GROUPS = ["fish", "bug", "critter", "forage"] as const;
export type CatchGroup = (typeof CATCH_GROUPS)[number];
export const CATCH_SORTS = ["ends", "price", "rarity", "name"] as const;
export type CatchSort = (typeof CATCH_SORTS)[number];

export type CatchEnd =
  | { kind: "hour"; at: number; left: number }
  | { kind: "weather" }
  | { kind: "season" }
  | { kind: "any" };

export interface Catch {
  entry: TodayEntry;
  group: CatchGroup;
  places: string[];
  ends: CatchEnd;
}

const HOURS = 24;
const WEATHER_RANK = 50;
const SEASON_RANK = 75;
const ANY_RANK = 100;

export function catchGroup(entry: TodayEntry): CatchGroup {
  if (entry.kind !== "critter") return "forage";
  return entry.art.category === "fish" || entry.art.category === "bug"
    ? entry.art.category
    : "critter";
}

function hoursUntilEnd(range: HourRange, hour: number): number {
  const left = (range[1] - hour + HOURS) % HOURS;
  return left === 0 ? HOURS : left;
}

function ruleEnd(rule: TodayRule, hour: number): CatchEnd {
  const open = rule.hours?.filter((range) => hourInRange(hour, range)) ?? [];
  if (open.length > 0) {
    const left = Math.max(...open.map((range) => hoursUntilEnd(range, hour)));
    return { kind: "hour", at: (hour + left) % HOURS, left };
  }
  if (rule.weather?.length) return { kind: "weather" };
  if (rule.seasons?.length) return { kind: "season" };
  return { kind: "any" };
}

export function endRank(end: CatchEnd): number {
  if (end.kind === "hour") return end.left;
  if (end.kind === "weather") return WEATHER_RANK;
  if (end.kind === "season") return SEASON_RANK;
  return ANY_RANK;
}

export function catchableNow(entries: readonly TodayEntry[], now: PlanetConditions): Catch[] {
  const found: Catch[] = [];
  for (const entry of entries) {
    const open = entry.rules.filter((rule) => rule.places.length > 0 && ruleMatches(rule, now));
    if (open.length === 0) continue;
    const ends = open
      .map((rule) => ruleEnd(rule, now.hour))
      .reduce((latest, end) => (endRank(end) > endRank(latest) ? end : latest));
    found.push({
      entry,
      group: catchGroup(entry),
      places: [...new Set(open.flatMap((rule) => rule.places))],
      ends,
    });
  }
  return found;
}

const hasLimit = (rule: TodayRule): boolean =>
  Boolean(rule.hours?.length || rule.weather?.length || rule.seasons?.length);

export function alwaysOut(entries: readonly TodayEntry[]): Catch[] {
  return entries.flatMap((entry) => {
    const open = entry.rules.filter((rule) => rule.places.length > 0 && !hasLimit(rule));
    if (open.length === 0) return [];
    return [
      {
        entry,
        group: catchGroup(entry),
        places: [...new Set(open.flatMap((rule) => rule.places))],
        ends: { kind: "any" } as const,
      },
    ];
  });
}

export function sortCatches(
  list: readonly Catch[],
  sort: CatchSort,
  collator: Intl.Collator,
): Catch[] {
  const rarity = (item: Catch) => item.entry.rarity ?? 0;
  const price = (item: Catch) => item.entry.price ?? -1;
  const tie = (a: Catch, b: Catch) =>
    rarity(b) - rarity(a) || a.entry.catalogNo - b.entry.catalogNo;
  return [...list].sort((a, b) => {
    if (sort === "ends") return endRank(a.ends) - endRank(b.ends) || tie(a, b);
    if (sort === "price") return price(b) - price(a) || tie(a, b);
    if (sort === "rarity") return tie(a, b);
    return collator.compare(a.entry.name, b.entry.name);
  });
}

export interface PlaceGroup {
  key: string;
  places: string[];
  items: Catch[];
}

export function groupByPlaces(list: readonly Catch[], order: readonly string[]): PlaceGroup[] {
  const groups = new Map<string, PlaceGroup>();
  for (const item of list) {
    const places = order.filter((place) => item.places.includes(place));
    const key = places.join("\u0000");
    const group = groups.get(key) ?? { key, places, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) =>
      b.places.length - a.places.length || order.indexOf(a.places[0]) - order.indexOf(b.places[0]),
  );
}
