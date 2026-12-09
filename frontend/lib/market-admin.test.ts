import { describe, expect, it } from "vitest";
import {
  axisTicks,
  dailyTotal,
  dayTickIndexes,
  niceStep,
  serverClock,
  timePositions,
} from "./market-admin";

describe("chart axes", () => {
  it("picks round steps", () => {
    expect(niceStep(18, 4)).toBe(5);
    expect(niceStep(36, 4)).toBe(10);
    expect(niceStep(3, 4)).toBe(1);
    expect(niceStep(0, 4)).toBe(1);
    expect(niceStep(900, 4)).toBe(250);
  });

  it("covers the data with clean ticks", () => {
    expect(axisTicks(6, 24)).toEqual([5, 10, 15, 20, 25]);
    expect(axisTicks(12, 48)).toEqual([10, 20, 30, 40, 50]);
    expect(axisTicks(0, 3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(20, 20)).toEqual([20, 21]);
  });
});

describe("time on the x axis", () => {
  it("reads a window in server time", () => {
    const window = "2026-12-08T11:00:00+00:00";
    expect(serverClock(window, "europe").toISOString()).toBe("2026-12-08T12:00:00.000Z");
    expect(serverClock(window, "america").toISOString()).toBe("2026-12-08T06:00:00.000Z");
    expect(serverClock(window, "asia").toISOString()).toBe("2026-12-08T19:00:00.000Z");
  });

  it("spaces windows by real time", () => {
    const stamps = [
      "2026-12-08T04:00:00+00:00",
      "2026-12-08T12:00:00+00:00",
      "2026-12-09T04:00:00+00:00",
    ];
    expect(timePositions(stamps, 300)).toEqual([0, 100, 300]);
    expect(timePositions([stamps[0]], 300)).toEqual([150]);
  });

  it("labels the first window of a day, thinned to fit", () => {
    const days = ["Dec 7", "Dec 7", "Dec 8", "Dec 8", "Dec 9", "Dec 10"];
    expect(dayTickIndexes(days, 10)).toEqual([0, 2, 4, 5]);
    expect(dayTickIndexes(days, 2)).toEqual([0, 4]);
    expect(dayTickIndexes([], 4)).toEqual([]);
  });

  it("adds up a day across servers", () => {
    expect(dailyTotal({ america: 2, europe: 3, asia: 0, tw: 1 })).toBe(6);
  });
});
