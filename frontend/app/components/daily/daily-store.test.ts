import { describe, expect, it } from "vitest";
import { gameDay } from "@/lib/daily-reset";
import { customId, doneToday, parseDaily, ticksOn, withTicks } from "./daily-store";

const at = (iso: string) => Date.parse(iso);

describe("daily tracker", () => {
  it("starts a new game day at the 11:00 UTC reset", () => {
    expect(gameDay(at("2026-12-06T10:59:59Z"))).toBe("2026-12-05");
    expect(gameDay(at("2026-12-06T11:00:00Z"))).toBe("2026-12-06");
    expect(gameDay(at("2026-12-07T03:00:00Z"))).toBe("2026-12-06");
  });

  it("forgets ticks from an earlier game day", () => {
    const state = { day: "2026-12-05", done: ["water"], custom: [] };
    expect(doneToday(state, at("2026-12-06T10:00:00Z"))).toEqual(["water"]);
    expect(doneToday(state, at("2026-12-06T11:00:01Z"))).toEqual([]);
  });

  it("keeps the ticks of each day, up to four days", () => {
    const start = { day: "2026-12-20", done: ["a"], custom: ["Dust"] };
    const days = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"];
    const state = days.reduce((kept, day) => withTicks(kept, day, [day]), start);
    expect(state).toMatchObject({ day: "2026-12-24", custom: ["Dust"] });
    expect(ticksOn(state, "2026-12-21")).toEqual(["2026-12-21"]);
    expect(ticksOn(state, "2026-12-20")).toEqual([]);
    expect(parseDaily(JSON.stringify(state))).toEqual(state);
  });

  it("drops the oldest day first when a late tick needs room", () => {
    const others = ["2026-12-15", "2026-12-24", "2026-12-14"].map((day) => ({ day, done: [day] }));
    const state = withTicks({ day: "2026-12-23", done: ["a"], custom: [], otherDays: others }, "2026-12-22", ["late"]);
    expect([state.day, ...(state.otherDays ?? []).map(({ day }) => day)]).toEqual([
      "2026-12-22",
      "2026-12-23",
      "2026-12-15",
      "2026-12-24",
    ]);
  });

  it("reads stored state defensively", () => {
    expect(parseDaily("not json")).toEqual({ day: "", done: [], custom: [] });
    expect(parseDaily('{"day":5,"done":["a",3,""],"custom":"x"}')).toEqual({
      day: "",
      done: ["a"],
      custom: [],
    });
    expect(customId("Feed the koi")).toBe("custom:Feed the koi");
  });
});
