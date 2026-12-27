import { describe, expect, it } from "vitest";
import { habits, routineAt, windowsOf } from "@/lib/routine-now";

const row = (activity: string, hours: string, close: string, early = close) => ({
  activity: { eng: activity, jpn: `${activity}-ja` },
  hours: { eng: hours, jpn: "x" },
  close: { eng: close },
  early: { eng: early },
});
const FREE = "No set time";
const rows = [
  row("Radio", "6:00–9:00", "Sometimes"),
  row("Watering", "6:00–10:00, 14:00–16:00", "Very often", "Often"),
  row("Drawing", "10:00–18:00", "Sometimes"),
  row("Warming up", "6:00–8:00", "Often"),
  row("Jogging", "6:00–8:00", "Rarely"),
  row("Napping", FREE, "Rarely"),
  row("Eating", FREE, "Often"),
  row("Reading", FREE, "Often", "Sometimes"),
  row("Singing", FREE, "Sometimes"),
];
const at = (hour: number) => routineAt(habits(rows, "eng"), hour);

describe("what a Neighbor is up to now", () => {
  it("names at most three plans that cover the hour, the most frequent first", () => {
    expect(at(7)).toEqual({ set: true, activities: ["Watering", "Warming up", "Radio"] });
    expect(at(12)).toEqual({ set: true, activities: ["Drawing"] });
  });

  it("ends a plan at its closing hour", () => {
    expect(at(8)?.activities).toEqual(["Watering", "Radio"]);
    expect(at(18)?.set).toBe(false);
  });

  it("falls back to what they do most often at any time, never to a plan for another hour", () => {
    expect(at(23)).toEqual({ set: false, activities: ["Eating", "Reading", "Singing"] });
  });

  it("covers a plan that runs past midnight and one that ends at it", () => {
    const night = habits([row("Stargazing", "22:00–2:00", "Often"), row("Tidying", "23:00–24:00", "Often")], "eng");
    expect(routineAt(night, 23)?.activities).toEqual(["Stargazing", "Tidying"]);
    expect(routineAt(night, 1)?.activities).toEqual(["Stargazing"]);
    expect(routineAt(night, 2)).toBeNull();
  });

  it("reads the hours from the English cell and the names from the page language", () => {
    expect(routineAt(habits(rows, "jpn"), 12)?.activities).toEqual(["Drawing-ja"]);
    expect(windowsOf("5:30–7:00, 17:00–18:00")).toEqual([[5.5, 7], [17, 18]]);
  });
});
