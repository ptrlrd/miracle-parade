import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { seasonRuns } from "@/lib/season-now";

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
