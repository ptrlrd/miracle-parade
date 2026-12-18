import { describe, expect, it } from "vitest";
import { SEASONS, WEATHERS } from "@/types/game-data";
import {
  CARD_ROW,
  conditionIndex,
  outNow,
  todayCardData,
  type TodayEntry,
  type TodayRule,
} from "./today";

function entry(catalogNo: number, rules: TodayRule[]): TodayEntry {
  return {
    art: { id: `c${catalogNo}`, kind: "critter" },
    kind: "critter",
    slug: `c${catalogNo}`,
    name: `Creature ${catalogNo}`,
    catalogNo,
    rarity: 1,
    price: 10,
    rules,
  };
}

const ENTRIES: TodayEntry[] = [
  entry(1, [{ places: ["Shore"], seasons: ["spring"], hours: [[6, 18]] }]),
  entry(2, [{ places: ["Shore"], hours: [[22, 4]] }]),
  entry(3, [{ places: ["Lake"], weather: ["rain"] }]),
  entry(4, [{ places: ["Lake"], seasons: ["winter"], weather: ["snow"] }]),
  entry(5, [{ places: ["Forest"] }]),
  entry(6, [{ places: ["Forest"], hours: [[0, 24]] }]),
  entry(7, [{ places: ["Hills"], seasons: ["summer", "autumn"] }]),
  entry(8, [{ places: ["Nowhere"], seasons: [], hours: [[3, 3]], weather: [] }]),
  entry(9, [{ places: ["Cave"], hours: [[12, 13]] }, { places: ["Pond"], weather: ["clear"] }]),
  entry(10, [{ places: ["Ridge"], seasons: ["autumn"], hours: [[5, 9]] }]),
];

describe("todayCardData", () => {
  it("counts the same creatures as the full list for every season, hour and weather", () => {
    const { counts } = todayCardData(ENTRIES);
    for (const season of SEASONS) {
      for (let hour = 0; hour < 24; hour++) {
        for (const weather of WEATHERS) {
          const now = { season, hour, weather };
          expect(counts[conditionIndex(now)]).toBe(outNow(ENTRIES, now).length);
        }
      }
    }
  });

  it("keeps the first creatures and places of every condition", () => {
    const { entries } = todayCardData(ENTRIES);
    for (const season of SEASONS) {
      for (let hour = 0; hour < 24; hour++) {
        for (const weather of WEATHERS) {
          const now = { season, hour, weather };
          const full = outNow(ENTRIES, now).slice(0, CARD_ROW);
          const slim = outNow(entries, now).slice(0, CARD_ROW);
          expect(slim.map((row) => [row.entry.slug, row.places])).toEqual(
            full.map((row) => [row.entry.slug, row.places]),
          );
        }
      }
    }
  });

  it("drops creatures that never reach the first row and the fields the card does not show", () => {
    const { entries } = todayCardData(ENTRIES);
    expect(entries.length).toBeLessThan(ENTRIES.length);
    expect(entries.map((row) => row.slug)).not.toContain("c8");
    for (const row of entries) expect(Object.keys(row).sort()).toEqual(["art", "kind", "name", "rules", "slug"]);
  });
});
