import { describe, expect, it } from "vitest";
import { monthsInSeason, seasonSpans, seasonTurn } from "./year-strip";

const filled = (seasons: Parameters<typeof monthsInSeason>[0]) =>
  monthsInSeason(seasons).flatMap((on, at) => (on ? [at + 1] : []));

describe("a creature's year", () => {
  it("fills the months of its seasons, across the new year for winter", () => {
    expect(filled(["spring", "summer"])).toEqual([3, 4, 5, 6, 7, 8]);
    expect(filled(["winter"])).toEqual([1, 2, 12]);
  });

  it("names the first and last month of each season", () => {
    expect(seasonSpans(["summer", "winter", "spring"])).toEqual([
      { season: "spring", first: 3, last: 5 },
      { season: "summer", first: 6, last: 8 },
      { season: "winter", first: 12, last: 2 },
    ]);
  });

  it("says when it comes back", () => {
    expect(seasonTurn(["spring", "summer"], { year: 2026, month: 12 })).toEqual({ out: false, month: 3, day: 1 });
    expect(seasonTurn(["autumn"], { year: 2026, month: 9 - 1 })).toEqual({ out: false, month: 9, day: 1 });
  });

  it("runs to the last day of the last month in a row, leap years included", () => {
    expect(seasonTurn(["spring", "summer"], { year: 2026, month: 4 })).toEqual({ out: true, month: 8, day: 31 });
    expect(seasonTurn(["winter"], { year: 2026, month: 12 })).toEqual({ out: true, month: 2, day: 28 });
    expect(seasonTurn(["winter"], { year: 2027, month: 12 })).toEqual({ out: true, month: 2, day: 29 });
    expect(seasonTurn(["winter", "spring"], { year: 2028, month: 1 })).toEqual({ out: true, month: 5, day: 31 });
  });
});
