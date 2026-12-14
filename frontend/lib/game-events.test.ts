import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  eventPhase,
  gameTime,
  readGameEvents,
  shownOnTimeline,
  sortEvents,
  timelineRange,
  weekTicks,
} from "./game-events";

const TABLE = {
  title: { eng: "Events" },
  sections: [
    {
      id: "events",
      title: { eng: "Events" },
      columns: [],
      rows: [
        { id: "web", kind: "web", name: { eng: "Launch" }, start: "2026-11-01", end: "2026-11-30T23:59:00+08:00" },
        {
          id: "letter",
          name: { eng: "Letter", jpn: "手紙" },
          start: "2026-12-04",
          end: "2027-01-03T05:59:59+08:00",
          rewards: { eng: "Outfit" },
          href: "https://example.org/1",
        },
        { id: "tea", name: { eng: "Tea" }, start: "2026-12-04", untilClaimed: "yes" },
        {
          id: "contest",
          kind: "creation",
          name: { eng: "Contest" },
          start: "2026-12-04",
          end: "2027-01-31",
          stages: [{ name: { eng: "Results" }, start: "2027-02-22", end: "2027-03-01" }],
        },
        { id: "later", name: { eng: "Later" }, start: "2027-02-01", end: "2027-02-10" },
        { name: { eng: "No id" } },
      ],
    },
  ],
} as unknown as DataTable;

const NOW = Date.parse("2026-12-14T12:00:00Z");

describe("reading events", () => {
  const events = readGameEvents(TABLE, "eng");

  it("reads every row with an id and a name", () => {
    expect(events.map((event) => event.id)).toEqual(["web", "letter", "tea", "contest", "later"]);
    expect(readGameEvents(TABLE, "jpn")[1].name).toBe("手紙");
  });

  it("reads a bare date as the game's day in UTC+8", () => {
    expect(gameTime("2026-12-04")).toBe(Date.parse("2026-12-03T16:00:00Z"));
    expect(gameTime("2027-01-31", true)).toBe(Date.parse("2027-01-31T15:59:59Z"));
    expect(gameTime("2027-01-03T05:59:59+08:00")).toBe(Date.parse("2027-01-02T21:59:59Z"));
    expect(gameTime("soon")).toBeNull();
  });

  it("marks events that run until every reward is claimed", () => {
    const tea = events.find((event) => event.id === "tea");
    expect(tea?.untilClaimed).toBe(true);
    expect(tea?.end).toBeNull();
  });

  it("knows which events are live, coming up or over", () => {
    const phases = Object.fromEntries(events.map((event) => [event.id, eventPhase(event, NOW)]));
    expect(phases).toEqual({ web: "ended", letter: "live", tea: "live", contest: "live", later: "upcoming" });
  });

  it("keeps an event live until its last stage ends", () => {
    const contest = events.find((event) => event.id === "contest")!;
    expect(eventPhase(contest, Date.parse("2027-02-25T00:00:00Z"))).toBe("live");
    expect(eventPhase(contest, Date.parse("2027-03-05T00:00:00Z"))).toBe("ended");
  });

  it("lists live events soonest ending first, then upcoming, then ended", () => {
    expect(sortEvents(events, NOW).map((event) => event.id)).toEqual(["letter", "contest", "tea", "later", "web"]);
  });
});

describe("the timeline", () => {
  const events = readGameEvents(TABLE, "eng");
  const range = timelineRange(events, NOW);

  it("starts three weeks back and reaches past the last end it shows", () => {
    expect(range.from).toBe(NOW - 21 * 86_400_000);
    expect(range.to).toBeGreaterThan(Date.parse("2027-03-01T00:00:00Z"));
    expect(range.to).toBeLessThanOrEqual(NOW + 90 * 86_400_000);
  });

  it("puts a tick on each Monday inside the range", () => {
    const ticks = weekTicks(range);
    expect(ticks.length).toBeGreaterThan(8);
    expect(ticks.every((tick) => new Date(tick).getUTCDay() === 1)).toBe(true);
    expect(ticks.every((tick) => tick > range.from && tick < range.to)).toBe(true);
  });

  it("keeps events that ended in the last three weeks and drops older ones", () => {
    const shown = (at: number) => {
      const window = timelineRange(events, at);
      return events.filter((event) => shownOnTimeline(event, window)).map((event) => event.id);
    };
    expect(shown(NOW)).toEqual(["web", "letter", "tea", "contest", "later"]);
    expect(shown(Date.parse("2027-01-10T00:00:00Z"))).toEqual(["letter", "tea", "contest", "later"]);
  });
});
