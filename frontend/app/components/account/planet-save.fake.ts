import type { DailyChanges, PlanetProfile } from "@/lib/editor-api";

type Daily = PlanetProfile["daily"];

const edited = (list: string[], add: string[] = [], remove: string[] = []): string[] => [
  ...new Set([...list.filter((item) => !remove.includes(item)), ...add]),
];

export function changeDaily(daily: Daily, { day, add, remove, addCustom, removeCustom }: DailyChanges): Daily {
  const { day: first, done, otherDays = [] } = daily;
  let days = [{ day: first, done }, ...otherDays].filter((each) => each.day);
  if (day !== undefined && (add?.length || remove?.length)) {
    const before = days.find((each) => each.day === day)?.done ?? [];
    days = [{ day, done: edited(before, add, remove) }, ...days.filter((each) => each.day !== day)];
  }
  const [active, ...others] = days.length > 0 ? days : [{ day: "", done: [] }];
  return {
    ...active,
    custom: edited(daily.custom, addCustom, removeCustom),
    ...(others.length > 0 ? { otherDays: others } : {}),
  };
}

export function savePlanet(planet: { daily: Daily }, sent: Record<string, unknown>): void {
  const { dailyChanges, ...rest } = sent;
  const daily = (dailyChanges as DailyChanges[]).reduce(changeDaily, planet.daily);
  Object.assign(planet, rest, { daily });
}
