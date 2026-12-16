import { describe, expect, it } from "vitest";
import type { TodayEntry } from "@/app/components/home/today";
import { catchableNow, groupByPlaces, sortCatches } from "./catch-now";

function entry(
  name: string,
  catalogNo: number,
  rules: TodayEntry["rules"],
  extra: Partial<TodayEntry> = {},
): TodayEntry {
  return {
    art: {
      id: `critter.${name}`,
      kind: "critter",
      category: "fish",
    } as TodayEntry["art"],
    kind: "critter",
    slug: name.toLowerCase(),
    name,
    catalogNo,
    rules,
    ...extra,
  };
}

const now = { season: "winter", hour: 20, weather: "rain" } as const;
const collator = new Intl.Collator("en");

const entries = [
  entry("Always", 1, [{ places: ["Hexia", "Taffeh"] }], { price: 10 }),
  entry("Night", 2, [{ places: ["Hexia"], hours: [[18, 22]] }], { price: 40 }),
  entry("LateNight", 3, [{ places: ["Taffeh"], hours: [[18, 6]] }], {
    price: 25,
    rarity: 3,
  }),
  entry("Rainy", 4, [{ places: ["Hexia"], weather: ["rain"] }]),
  entry("Wintry", 5, [{ places: ["Hexia", "Taffeh"], seasons: ["winter"] }]),
  entry("Summer", 6, [{ places: ["Hexia"], seasons: ["summer"] }]),
];

describe("catch now", () => {
  it("keeps what is out and knows when each window closes", () => {
    const out = catchableNow(entries, now);
    expect(out.map((item) => item.entry.name)).not.toContain("Summer");
    const night = out.find((item) => item.entry.name === "Night");
    expect(night?.ends).toEqual({ kind: "hour", at: 22, left: 2 });
    expect(out.find((item) => item.entry.name === "LateNight")?.ends).toEqual({
      kind: "hour",
      at: 6,
      left: 10,
    });
  });

  it("sorts by what leaves first, then weather, season and any time", () => {
    const out = sortCatches(catchableNow(entries, now), "ends", collator);
    expect(out.map((item) => item.entry.name)).toEqual([
      "Night",
      "LateNight",
      "Rainy",
      "Wintry",
      "Always",
    ]);
  });

  it("sorts by sell price with unknown prices last", () => {
    const out = sortCatches(catchableNow(entries, now), "price", collator);
    expect(out.slice(0, 3).map((item) => item.entry.name)).toEqual([
      "Night",
      "LateNight",
      "Always",
    ]);
  });

  it("counts a creature as out until its last open window closes", () => {
    const twice = entry("Twice", 7, [
      { places: ["Hexia"], hours: [[18, 21]] },
      { places: ["Hexia"], weather: ["rain"] },
    ]);
    expect(catchableNow([twice], now)[0].ends).toEqual({ kind: "weather" });
  });

  it("groups by the exact set of places, widest first", () => {
    const groups = groupByPlaces(catchableNow(entries, now), ["Hexia", "Taffeh"]);
    expect(groups.map((group) => group.places)).toEqual([
      ["Hexia", "Taffeh"],
      ["Hexia"],
      ["Taffeh"],
    ]);
    expect(groups[0].items.map((item) => item.entry.name)).toEqual(["Always", "Wintry"]);
  });
});
