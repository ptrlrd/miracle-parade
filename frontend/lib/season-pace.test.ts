import { describe, expect, it } from "vitest";
import { resetHourUtc } from "./daily-reset";
import type { DataTable } from "./data-tables";
import {
  asChoices,
  dailyAmount,
  earningDays,
  NO_CHOICES,
  parseChoices,
  perDayOf,
  readSeasonTracks,
  seasonPace,
  topStage,
  trackLeft,
  withoutUsualPerDay,
  withPass,
  withPerDay,
  type PaceChoices,
} from "./season-pace";

const FREE = [6, 6, 6, 10, 10, 10, 10, 10, 10, 11, 12];
const NEIGHBORS = [
  ["neighbor.12", "Medowlyn", "Medowlyn-de"],
  ["neighbor.1008", "Rebella", "Rebella-de"],
  ["neighbor.1019", "Heyu", "Heyu-de"],
];

function keepsakeRows(skip: (stage: number) => boolean = () => false) {
  return NEIGHBORS.flatMap(([ref, eng, deu]) => {
    const neighbor = [{ name: { eng, deu }, ref }];
    return [
      ...FREE.flatMap((cost, at) =>
        skip(at + 1)
          ? []
          : [
              { neighbor, stage: at + 1, track: { eng: "Free", deu: "Kostenlos" }, cost },
              { neighbor, stage: at + 1, track: { eng: "Travel Pass", deu: "Reisekarte" } },
            ],
      ),
      { neighbor, stage: 12, track: { eng: "Travel Pass", deu: "Reisekarte" }, cost: 13 },
    ];
  });
}

const season = (rows: ReturnType<typeof keepsakeRows>): DataTable => ({
  title: { eng: "Season of Snowfall" },
  sections: [{ id: "neighbor-keepsakes", title: { eng: "Neighbor Keepsakes" }, columns: [], rows }],
});

const TRACKS = readSeasonTracks(season(keepsakeRows()), "eng")!.tracks;
const choices = (over: Partial<PaceChoices> = {}): PaceChoices => ({ ...NO_CHOICES, ...over });
const all = (stage: number) => Object.fromEntries(TRACKS.map((track) => [track.id, stage]));
const at = (text: string) => Date.parse(text);

describe("the season's Keepsake tracks", () => {
  it("adds up the free stages and keeps the pass stage apart", () => {
    const found = readSeasonTracks(season(keepsakeRows()), "deu");
    expect(found?.passLabel).toBe("Reisekarte");
    expect(found?.tracks.map((track) => track.name)).toEqual(["Medowlyn-de", "Rebella-de", "Heyu-de"]);
    for (const track of TRACKS) {
      expect(track.free).toEqual(FREE);
      expect(track.pass).toEqual([13]);
      expect(trackLeft(track, choices())).toBe(101);
      expect(trackLeft(track, choices({ pass: true }))).toBe(114);
      expect(topStage(track, false)).toBe(11);
      expect(topStage(track, true)).toBe(12);
    }
  });

  it("is unknown when the table is missing or has a gap in its stages", () => {
    expect(readSeasonTracks(null, "eng")).toBeNull();
    expect(readSeasonTracks({ title: {}, sections: [] }, "eng")).toBeNull();
    expect(readSeasonTracks(season(keepsakeRows((stage) => stage === 4)), "eng")).toBeNull();
    expect(readSeasonTracks(season([]), "eng")).toBeNull();
  });

  it("counts only the stages still ahead", () => {
    const [first] = TRACKS;
    expect(trackLeft(first, choices({ reached: { [first.id]: 3 } }))).toBe(83);
    expect(trackLeft(first, choices({ reached: { [first.id]: 11 } }))).toBe(0);
    expect(trackLeft(first, choices({ reached: { [first.id]: 11 }, pass: true }))).toBe(13);
    expect(trackLeft(first, choices({ reached: { [first.id]: 12 }, pass: true }))).toBe(0);
    expect(trackLeft(first, choices({ reached: { [first.id]: 40 } }))).toBe(0);
    expect(trackLeft(first, choices({ reached: { [first.id]: -2 } }))).toBe(101);
  });
});

describe("what a day's Daily Footprints pay", () => {
  const task = (set: number, qty: number, note?: string) => ({
    set,
    reward: [{ name: { eng: "Snowspring Archiboo" }, qty }],
    ...(note ? { note: { eng: note } } : {}),
  });
  const daily = (rows: object[]): DataTable => ({
    title: {},
    sections: [{ id: "footprints", title: {}, columns: [], rows: rows as never }],
  });

  it("is a full set, without the alternate tasks", () => {
    const rows = [
      ...[1, 1, 1, 1].map((qty) => task(1, qty)),
      ...[1, 1, 1].map((qty) => task(8, qty)),
      ...[1, 1, 1].map((qty) => task(8, qty, "Alternate")),
    ];
    expect(dailyAmount(daily(rows))).toBe(4);
  });

  it("is unknown without the table", () => {
    expect(dailyAmount(null)).toBeNull();
    expect(dailyAmount(daily([]))).toBeNull();
  });

  it("starts one higher with the pass until the player sets their own", () => {
    expect(perDayOf(choices(), 4)).toBe(4);
    expect(perDayOf(choices({ pass: true }), 4)).toBe(5);
    expect(perDayOf(choices({ pass: true, perDay: 3 }), 4)).toBe(3);
  });
});

describe("the days left to earn", () => {
  const asia = resetHourUtc("asia");
  const america = resetHourUtc("america");
  const DATE_ONLY_END = at("2027-02-22T23:59:59+08:00");
  const EXACT_END = at("2027-02-22T05:59:59+08:00");

  it("counts whole game days including today", () => {
    expect(earningDays(DATE_ONLY_END, at("2026-12-29T12:00:00+08:00"), asia, false)).toBe(55);
    expect(earningDays(EXACT_END, at("2026-12-29T12:00:00+08:00"), asia, false)).toBe(55);
    expect(earningDays(DATE_ONLY_END, at("2026-12-29T12:00:00-05:00"), america, false)).toBe(55);
  });

  it("drops today once the day's Daily Footprints are ticked", () => {
    expect(earningDays(DATE_ONLY_END, at("2026-12-29T12:00:00+08:00"), asia, true)).toBe(54);
  });

  it("turns over at the daily reset, not at midnight", () => {
    expect(earningDays(EXACT_END, at("2026-12-30T05:59:00+08:00"), asia, false)).toBe(55);
    expect(earningDays(EXACT_END, at("2026-12-30T06:00:00+08:00"), asia, false)).toBe(54);
  });

  it("runs out on the last day and never goes below zero", () => {
    expect(earningDays(EXACT_END, at("2027-02-21T12:00:00+08:00"), asia, false)).toBe(1);
    expect(earningDays(EXACT_END, at("2027-02-21T12:00:00+08:00"), asia, true)).toBe(0);
    expect(earningDays(EXACT_END, at("2027-02-22T07:00:00+08:00"), asia, false)).toBe(0);
    expect(earningDays(EXACT_END, at("2027-03-01T07:00:00+08:00"), asia, true)).toBe(0);
  });
});

describe("whether the player finishes", () => {
  const ids = TRACKS.map((track) => track.id);

  it("is 83 short from nothing with 55 days and no pass, with two Neighbors still possible", () => {
    expect(seasonPace(TRACKS, choices(), 4, 55)).toEqual({
      kind: "short",
      need: 303,
      earn: 220,
      days: 55,
      short: 83,
      still: { kind: "some", count: 2, of: 3 },
    });
  });

  it("names the Neighbors when only one pair fits", () => {
    const reached = { [ids[0]]: 0, [ids[1]]: 6, [ids[2]]: 9 };
    const result = seasonPace(TRACKS, choices({ reached }), 4, 20);
    expect(result).toMatchObject({ kind: "short", need: 177, earn: 80, short: 97 });
    expect(result).toMatchObject({ still: { kind: "named", names: ["Rebella", "Heyu"] } });
  });

  it("says when not even one can be finished", () => {
    expect(seasonPace(TRACKS, choices(), 4, 10)).toMatchObject({ kind: "short", short: 263, still: { kind: "none" } });
    expect(seasonPace(TRACKS, choices(), 4, 0)).toMatchObject({ kind: "short", earn: 0, short: 303, still: { kind: "none" } });
  });

  it("counts what the player already holds", () => {
    expect(seasonPace(TRACKS, choices({ have: 90 }), 4, 55)).toEqual({
      kind: "finish",
      need: 213,
      earn: 220,
      days: 55,
      spare: 7,
    });
    expect(seasonPace(TRACKS, choices({ have: 400 }), 4, 0)).toMatchObject({ kind: "finish", need: 0, spare: 97 });
  });

  it("adds the pass stage and the pass's extra one a day", () => {
    expect(seasonPace(TRACKS, choices({ pass: true }), 4, 55)).toMatchObject({
      kind: "short",
      need: 342,
      earn: 275,
      short: 67,
    });
    expect(seasonPace(TRACKS, choices({ pass: true, perDay: 7 }), 4, 55)).toMatchObject({
      kind: "finish",
      earn: 385,
      spare: 43,
    });
  });

  it("is done when every track is at its last stage", () => {
    expect(seasonPace(TRACKS, choices({ reached: all(11) }), 4, 55)).toEqual({ kind: "done", free: true });
    expect(seasonPace(TRACKS, choices({ reached: all(11), pass: true }), 4, 55)).toMatchObject({ need: 39 });
    expect(seasonPace(TRACKS, choices({ reached: all(12), pass: true }), 4, 55)).toEqual({ kind: "done", free: false });
  });
});

describe("what the browser keeps", () => {
  it("reads back only sane numbers", () => {
    expect(parseChoices(null)).toBeNull();
    expect(parseChoices("not json")).toBeNull();
    expect(parseChoices("7")).toBeNull();
    expect(asChoices({ reached: { a: 3.9, b: -1, c: "x" }, have: 1e9, pass: "yes", perDay: 250 })).toEqual({
      reached: { a: 3, b: 0, c: 0 },
      have: 999,
      pass: false,
      perDay: 99,
    });
    expect(asChoices({})).toEqual(NO_CHOICES);
  });

  it("pulls stage 12 back to 11 when the pass is turned off", () => {
    const [first] = TRACKS;
    const on = withPass(choices({ reached: { [first.id]: 12 }, pass: true }), TRACKS, true, 4);
    expect(on.reached[first.id]).toBe(12);
    const off = withPass(on, TRACKS, false, 4);
    expect(off.pass).toBe(false);
    expect(off.reached[first.id]).toBe(11);
  });
});

describe("when several tracks could still be finished", () => {
  const [medowlyn, rebella, heyu] = TRACKS;
  const stillAt = (from: PaceChoices, days: number) => {
    const result = seasonPace(TRACKS, from, 4, days);
    return result.kind === "short" ? result.still : null;
  };

  it("names Neighbors only when no other choice fits", () => {
    const ahead = choices({ reached: { [heyu.id]: 9 } });
    expect(stillAt(ahead, 10)).toEqual({ kind: "named", names: ["Heyu"] });
    const two = choices({ reached: { [heyu.id]: 9, [rebella.id]: 6 } });
    expect(stillAt(two, 20)).toEqual({ kind: "named", names: ["Rebella", "Heyu"] });
  });

  it("counts the tracks when any of several would do", () => {
    expect(stillAt(choices(), 30)).toEqual({ kind: "some", count: 1, of: 3 });
    const one = choices({ reached: { [medowlyn.id]: 11 } });
    expect(stillAt(one, 30)).toEqual({ kind: "some", count: 1, of: 2 });
  });

  it("counts them when a dearer track could stand in for a cheaper one", () => {
    const near = choices({ reached: { [medowlyn.id]: 10, [rebella.id]: 9, [heyu.id]: 9 } });
    expect(trackLeft(medowlyn, near)).toBe(12);
    expect(stillAt(near, 6)).toEqual({ kind: "some", count: 1, of: 3 });
    expect(stillAt(near, 3)).toEqual({ kind: "named", names: ["Medowlyn"] });
  });
});

describe("the Archiboos a day box", () => {
  const set = choices({ reached: all(5) });
  const tap = (from: PaceChoices, by: number) => withPerDay(from, 4, perDayOf(from, 4) + by);

  it("follows the pass after a tap down and a tap up with the pass on", () => {
    const on = withPass(set, TRACKS, true, 4);
    const touched = tap(tap(on, -1), 1);
    expect(perDayOf(touched, 4)).toBe(5);
    expect(touched.perDay).toBeNull();
    const off = withPass(touched, TRACKS, false, 4);
    expect(perDayOf(off, 4)).toBe(4);
    expect(seasonPace(TRACKS, off, 4, 40)).toMatchObject({ kind: "short", need: 189, earn: 160, short: 29 });
    expect(seasonPace(TRACKS, { ...off, perDay: 5 }, 4, 40).kind).toBe("finish");
  });

  it("follows the pass after a tap up and a tap down with the pass off", () => {
    const touched = tap(tap(set, 1), -1);
    expect(perDayOf(touched, 4)).toBe(4);
    expect(touched.perDay).toBeNull();
    expect(perDayOf(withPass(touched, TRACKS, true, 4), 4)).toBe(5);
  });

  it("keeps a number the player really chose, through the pass and back", () => {
    const seven = tap(tap(tap(set, 1), 1), 1);
    expect(seven.perDay).toBe(7);
    const on = withPass(seven, TRACKS, true, 4);
    expect(perDayOf(on, 4)).toBe(7);
    expect(perDayOf(withPass(on, TRACKS, false, 4), 4)).toBe(7);
  });

  it("lets go of a chosen number once it equals the usual one", () => {
    const four = tap(withPass(set, TRACKS, true, 4), -1);
    expect(four.perDay).toBe(4);
    const off = withPass(four, TRACKS, false, 4);
    expect(off.perDay).toBeNull();
    expect(perDayOf(withPass(off, TRACKS, true, 4), 4)).toBe(5);
  });

  it("repairs a number an older visit saved although it was the usual one", () => {
    const old = choices({ pass: true, perDay: 5 });
    expect(withoutUsualPerDay(old, 4).perDay).toBeNull();
    expect(perDayOf(withPass(old, TRACKS, false, 4), 4)).toBe(4);
    const free = choices({ perDay: 4 });
    expect(perDayOf(withPass(free, TRACKS, true, 4), 4)).toBe(5);
  });
});
