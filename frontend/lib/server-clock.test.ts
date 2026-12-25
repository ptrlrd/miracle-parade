import { describe, expect, it } from "vitest";
import { applyState, defaultState, setHour } from "@/app/components/browse/state";
import type { BrowseConfig, BrowseItem } from "@/app/components/browse/types";
import { SERVERS, type GameServer } from "./daily-reset";
import { serverMoment, serverTimeText } from "./server-clock";

const config: BrowseConfig = {
  segment: "gallery",
  noun: "entries",
  searchPlaceholder: "",
  primary: [],
  facets: [],
  sorts: [{ key: "catalog", label: "Number", field: "catalog", dir: "asc" }],
  labels: {},
  layout: "plates",
  plate: [],
  preview: { tags: [], facts: [] },
  columns: [],
  hourFilter: true,
};

function creature(name: string, hours: [number, number][]): BrowseItem {
  return {
    id: name,
    kind: "critter",
    slug: name,
    href: `/gallery/${name}`,
    name,
    description: "",
    art: { id: name, kind: "critter" },
    catalogNo: 1,
    search: name,
    hours,
    facets: {},
    sort: { catalog: 1 },
    fields: {},
  };
}

const POOL = [creature("afternoon", [[12, 18]]), creature("evening", [[18, 24]]), creature("small hours", [[0, 4]])];

function outNow(instant: string, server: GameServer): string[] {
  const { hour } = serverMoment(Date.parse(instant), server);
  return applyState(POOL, setHour(defaultState(config), "now"), config, "en", undefined, hour).items.map((i) => i.name);
}

describe("game server clock", () => {
  it("reads each server's own hour from the same instant", () => {
    const now = Date.parse("2026-07-15T12:30:00Z");
    expect(SERVERS.map((server) => serverMoment(now, server).hour)).toEqual([7, 13, 20, 20]);
  });

  it("moves to the next or previous day, month and year with the server", () => {
    const eve = Date.parse("2026-12-31T23:30:00Z");
    expect(serverMoment(eve, "america")).toEqual({ year: 2026, month: 12, day: 31, hour: 18 });
    expect(serverMoment(eve, "europe")).toEqual({ year: 2027, month: 1, day: 1, hour: 0 });
    expect(serverMoment(eve, "asia")).toEqual({ year: 2027, month: 1, day: 1, hour: 7 });
    expect(serverMoment(Date.parse("2026-03-01T04:59:59Z"), "america")).toEqual({ year: 2026, month: 2, day: 28, hour: 23 });
    expect(serverMoment(Date.parse("2026-03-01T05:00:00Z"), "america")).toEqual({ year: 2026, month: 3, day: 1, hour: 0 });
  });

  it("gives a Pacific visitor on the America server what is out at 6 PM there, not at 3 PM at home", () => {
    expect(outNow("2026-12-24T15:10:00-08:00", "america")).toEqual(["evening"]);
    expect(outNow("2026-12-24T14:59:00-08:00", "america")).toEqual(["afternoon"]);
    expect(outNow("2026-12-24T21:30:00-08:00", "america")).toEqual(["small hours"]);
  });

  it("shows other creatures to a visitor who picks another server", () => {
    expect(outNow("2026-12-24T15:10:00-08:00", "europe")).toEqual(["small hours"]);
    expect(outNow("2026-12-24T03:10:00-08:00", "asia")).toEqual(["evening"]);
  });

  it("writes the server's time in the reader's own format", () => {
    const now = Date.parse("2026-12-24T14:24:00-08:00");
    expect(serverTimeText(now, "america", "en").replace(/\s/g, " ")).toBe("5:24 PM");
    expect(serverTimeText(now, "europe", "de")).toBe("23:24");
  });
});
