import { describe, expect, it } from "vitest";
import { gameDay } from "@/lib/daily-reset";
import { customId, doneToday, parseDaily } from "./daily-store";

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
