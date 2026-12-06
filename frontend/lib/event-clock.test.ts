import { describe, expect, it } from "vitest";
import { parseBanners } from "./banners";
import { clockItems, serverTime, timeLeft, type ClockWindow } from "./event-clock";

const at = (iso: string) => Date.parse(iso);

const WINDOWS: ClockWindow[] = [
  { key: "a", kind: "season", title: "Autumn", start: "2026-06-07T06:00:00", end: "2026-12-04T05:59:59" },
  { key: "w", kind: "season", title: "Winter", start: "2026-12-04T06:00:00", end: "2027-02-25T05:59:59" },
  { key: "s", kind: "season", title: "Spring", start: "2027-02-25T06:00:00", end: "2027-05-31T05:59:59" },
  { key: "u", kind: "season", title: "Summer", start: "2027-05-31T06:00:00", end: "2027-09-01T05:59:59" },
  { key: "m1", kind: "market", title: "Crop market", detail: "Rice", start: "2026-11-30T06:00:00", end: "2026-12-07T05:59:59" },
  { key: "m2", kind: "market", title: "Crop market", detail: "Corn", start: "2026-12-07T06:00:00", end: "2026-12-14T05:59:59" },
  { key: "m3", kind: "market", title: "Crop market", detail: "Wheat", start: "2026-12-14T06:00:00", end: "2026-12-21T05:59:59" },
];

const BANNERS = parseBanners(`| Pool | What | Ends |
|---|---|---|
| Old Pool | Gone | 2026-12-01 05:59 server time |
| Cloud Waltz | Two outfit sets | 2027-01-05 05:59 server time |
| Floradise | Themed furniture | 2026-12-08 05:29 UTC+8 |`);

describe("server time", () => {
  it("reads a clock time in the chosen server's zone", () => {
    expect(new Date(serverTime("2026-12-04T06:00:00", "america")).toISOString()).toBe(
      "2026-12-04T11:00:00.000Z",
    );
    expect(new Date(serverTime("2026-12-04T06:00:00", "asia")).toISOString()).toBe(
      "2026-12-03T22:00:00.000Z",
    );
    expect(new Date(serverTime("2026-12-04T06:00", "europe")).toISOString()).toBe(
      "2026-12-04T05:00:00.000Z",
    );
  });

  it("rejects anything that is not a plain clock time", () => {
    expect(serverTime("soon", "america")).toBeNaN();
    expect(serverTime("2026-12-04", "america")).toBeNaN();
  });
});

describe("time left", () => {
  it("splits into days, hours and minutes", () => {
    expect(timeLeft(0)).toEqual({ days: 0, hours: 0, minutes: 0 });
    expect(timeLeft(59_999)).toEqual({ days: 0, hours: 0, minutes: 0 });
    expect(timeLeft(((2 * 24 + 3) * 60 + 4) * 60_000 + 30_000)).toEqual({
      days: 2,
      hours: 3,
      minutes: 4,
    });
  });

  it("never goes below zero", () => {
    expect(timeLeft(-5_000_000)).toEqual({ days: 0, hours: 0, minutes: 0 });
  });
});

describe("clock items", () => {
  const now = at("2026-12-06T12:00:00Z");
  const items = clockItems({ banners: BANNERS, windows: WINDOWS }, "america", now);

  it("lists soonest first", () => {
    const times = items.map((item) => item.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(items.map((item) => item.key)).toEqual([
      "market:ends:m1",
      "reset:daily",
      "banner:Floradise",
      "banner:Cloud Waltz",
      "season:ends:w",
    ]);
  });

  it("drops what has ended", () => {
    expect(items.some((item) => item.title === "Old Pool")).toBe(false);
    expect(items.some((item) => item.title === "Autumn")).toBe(false);
  });

  it("counts down to the next start only when nothing of that kind is running", () => {
    expect(items.some((item) => item.phase === "starts")).toBe(false);
    const gap: ClockWindow[] = [
      { key: "g1", kind: "market", title: "Crop market", start: "2026-12-10T06:00:00", end: "2026-12-14T05:59:59" },
      { key: "g2", kind: "market", title: "Crop market", start: "2026-12-14T06:00:00", end: "2026-12-21T05:59:59" },
    ];
    const waiting = clockItems({ banners: [], windows: gap }, "america", now);
    expect(waiting.map((item) => item.key)).toEqual(["reset:daily", "market:starts:g1"]);
    expect(new Date(waiting[1].at).toISOString()).toBe("2026-12-10T11:00:00.000Z");
  });

  it("puts the next daily reset at 06:00 server time", () => {
    const reset = (server: "america" | "europe" | "asia") =>
      new Date(
        clockItems({ banners: [], windows: [] }, server, now).find((item) => item.kind === "reset")!.at,
      ).toISOString();
    expect(reset("america")).toBe("2026-12-07T11:00:00.000Z");
    expect(reset("europe")).toBe("2026-12-07T05:00:00.000Z");
    expect(reset("asia")).toBe("2026-12-06T22:00:00.000Z");
  });

  it("moves server-time ends with the server and keeps stated offsets fixed", () => {
    const asia = clockItems({ banners: BANNERS, windows: WINDOWS }, "asia", now);
    const find = (list: typeof items, key: string) => list.find((item) => item.key === key)!.at;
    expect(find(items, "season:ends:w") - find(asia, "season:ends:w")).toBe(13 * 3_600_000);
    expect(find(items, "banner:Floradise")).toBe(find(asia, "banner:Floradise"));
  });

  it("is only the daily reset when there is no data", () => {
    expect(clockItems({ banners: [], windows: [] }, "america", now).map((item) => item.kind)).toEqual([
      "reset",
    ]);
  });

  it("skips windows with unreadable times", () => {
    const broken: ClockWindow[] = [{ key: "x", kind: "season", title: "?", start: "soon", end: "later" }];
    expect(clockItems({ banners: [], windows: broken }, "america", now)).toHaveLength(1);
  });

  it("drops a window at the moment it ends", () => {
    const end = serverTime("2026-12-07T05:59:59", "america");
    const after = clockItems({ banners: [], windows: WINDOWS }, "america", end);
    expect(after.some((item) => item.key === "market:ends:m1")).toBe(false);
  });
});
