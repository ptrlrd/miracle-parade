import { describe, expect, it } from "vitest";
import {
  EMPTY_DETAILS,
  changesBetween,
  dailyChanges,
  withChanges,
  type PlanetDetails,
} from "@/app/components/account/planet-changes";
import { MAX_CUSTOM, MAX_DONE, MAX_TASK_LENGTH, customId, parseDaily } from "@/app/components/daily/daily-store";
import { BEFORE_RESET_TASKS, WHENEVER_TASKS, dailyEventOn } from "./daily-tasks";
import type { GameEvent } from "./game-events";

const KEPT_IDS = ["water", "glenn", "diy", "stardash", "neighbors", "mors", "footprints", "pass", "market"];
const DAY = "2026-12-25";
const builtIn: string[] = [...BEFORE_RESET_TASKS, ...WHENEVER_TASKS];
const own = Array.from({ length: MAX_CUSTOM }, (_, at) => `${at} `.padEnd(MAX_TASK_LENGTH, "x"));
const everything = [...builtIn, ...own.map(customId)];

const event = (id: string, start: string, end: string): GameEvent => ({
  id,
  kind: "event",
  name: id,
  start: Date.parse(start),
  end: Date.parse(end),
  untilClaimed: false,
  rewards: "",
  href: null,
  stages: [],
});

describe("the daily task list", () => {
  it("holds 12 and 9 tasks, each once, with the ids players have ticked before", () => {
    expect([BEFORE_RESET_TASKS.length, WHENEVER_TASKS.length]).toEqual([12, 9]);
    expect(new Set(builtIn).size).toBe(21);
    expect(builtIn).toEqual(expect.arrayContaining(KEPT_IDS));
  });

  it("leaves room under the daily cap with every built-in and own task ticked", () => {
    expect(everything.length).toBeLessThan(MAX_DONE);
    const raw = JSON.stringify({ day: DAY, done: everything, custom: own });
    expect(parseDaily(raw)).toEqual({ day: DAY, done: everything, custom: own });
  });

  it("carries every tick to the account and back", () => {
    const mine: PlanetDetails = { ...EMPTY_DETAILS, daily: { day: DAY, done: everything, custom: own } };
    expect(dailyChanges(EMPTY_DETAILS, mine)[0]).toEqual({ day: DAY, add: everything, remove: [] });
    expect(withChanges(EMPTY_DETAILS, changesBetween(EMPTY_DETAILS, mine)).daily).toEqual(mine.daily);
  });
});

describe("the event with daily tasks", () => {
  const starry = event("starry-surprise-day", "2026-12-15T16:00:00Z", "2026-12-28T15:59:59Z");
  const season = event("season-of-snowfall", "2026-12-10T16:00:00Z", "2027-02-22T15:59:59Z");

  it("is picked only while it runs, and never from events without daily tasks", () => {
    const on = (iso: string) => dailyEventOn([season, starry], Date.parse(iso))?.id;
    expect(on("2026-12-15T15:00:00Z")).toBeUndefined();
    expect(on("2026-12-25T12:00:00Z")).toBe("starry-surprise-day");
    expect(on("2026-12-28T16:00:00Z")).toBeUndefined();
    expect(dailyEventOn([season], Date.parse("2026-12-25T12:00:00Z"))).toBeNull();
  });
});
