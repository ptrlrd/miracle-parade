import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { seasonEnd, seasonEnding, seasonName, seasonRuns } from "@/lib/season-now";

const events = (rows: Record<string, unknown>[]) =>
  ({ title: {}, sections: [{ id: "events", title: {}, columns: [], rows }] }) as unknown as DataTable;
const snowfall = { id: "season-of-snowfall", name: { eng: "Season of Snowfall" }, start: "2026-12-11", end: "2027-02-22" };
const on = (iso: string, rows = [snowfall] as Record<string, unknown>[]) => seasonRuns(events(rows), "season-of-snowfall", Date.parse(iso));

describe("whether a season is running", () => {
  it("runs from its first to its last day in the event list", () => {
    expect(on("2026-12-10T12:00:00Z")).toBe(false);
    expect(on("2026-12-26T12:00:00Z")).toBe(true);
    expect(on("2027-02-22T12:00:00Z")).toBe(true);
    expect(on("2027-02-23T12:00:00Z")).toBe(false);
  });

  it("isn't claimed when the event list has no such season or no end date", () => {
    expect(on("2026-12-26T12:00:00Z", [])).toBe(false);
    expect(on("2026-12-26T12:00:00Z", [{ ...snowfall, end: undefined }])).toBe(false);
    expect(seasonRuns(null, "season-of-snowfall", Date.parse("2026-12-26"))).toBe(false);
  });
});

describe("when the season a game notice names ends", () => {
  const notices = {
    warning: { eng: "Season of Snowfall is ending in 7 days, after which you will no longer be able to claim Keepsakes." },
    message: { eng: "The Season of Snowfall has ended, and the Snowspring Archiboos have moved on." },
  };
  const others = [
    { id: "season-of-snowfall-creation-event", name: { eng: "Creation Event" }, start: "2026-12-04", end: "2027-01-31" },
    { id: "snowfall-story", name: { eng: "Story" }, start: "2026-12-16", end: "2027-02-01" },
  ];
  const at = (iso: string, rows: Record<string, unknown>[] = [...others, snowfall], said = notices) =>
    seasonEnding(events(rows), said, Date.parse(iso));
  const lastSecond = Date.parse("2027-02-22T23:59:59+08:00");

  it("takes the end from the named season, not from events with similar names", () => {
    expect(at("2026-12-28T12:00:00Z")).toEqual({ at: lastSecond, over: false });
  });

  it("is over only once the last day has passed", () => {
    expect(at("2027-02-22T23:59:59+08:00")?.over).toBe(false);
    expect(at("2027-02-23T00:00:00+08:00")?.over).toBe(true);
  });

  it("says nothing without a matching event or an end date", () => {
    expect(at("2026-12-28T12:00:00Z", others)).toBeNull();
    expect(at("2026-12-28T12:00:00Z", [{ ...snowfall, end: undefined }])).toBeNull();
    expect(at("2026-12-28T12:00:00Z", undefined, { warning: { eng: "The season is ending." }, message: { eng: "It has ended." } })).toBeNull();
    expect(seasonEnding(null, notices, Date.parse("2026-12-28"))).toBeNull();
  });
});

describe("the season a guide is about", () => {
  it("has an end only when the event list gives that season one", () => {
    const at = (iso: string, rows: Record<string, unknown>[] = [snowfall]) => seasonEnd(events(rows), "season-of-snowfall", Date.parse(iso));
    const lastSecond = Date.parse("2027-02-22T23:59:59+08:00");
    expect(at("2026-12-28T12:00:00Z")).toEqual({ at: lastSecond, over: false });
    expect(at("2027-02-23T12:00:00Z")).toEqual({ at: lastSecond, over: true });
    expect(at("2026-12-28T12:00:00Z", [])).toBeNull();
    expect(at("2026-12-28T12:00:00Z", [{ ...snowfall, end: undefined }])).toBeNull();
  });

  it("is named by the start of the guide's title", () => {
    expect(seasonName({ eng: "Season of Snowfall: Start Time and Rewards" }, "eng")).toBe("Season of Snowfall");
  });
});
