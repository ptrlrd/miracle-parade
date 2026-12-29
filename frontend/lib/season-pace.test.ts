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
  withPass,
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
      still: ["Medowlyn", "Rebella"],
    });
  });

  it("names the Neighbors with the least left first", () => {
    const reached = { [ids[0]]: 0, [ids[1]]: 6, [ids[2]]: 9 };
    const result = seasonPace(TRACKS, choices({ reached }), 4, 20);
    expect(result).toMatchObject({ kind: "short", need: 177, earn: 80, short: 97, still: ["Heyu", "Rebella"] });
  });

  it("says when not even one can be finished", () => {
    expect(seasonPace(TRACKS, choices(), 4, 10)).toMatchObject({ kind: "short", short: 263, still: [] });
    expect(seasonPace(TRACKS, choices(), 4, 0)).toMatchObject({ kind: "short", earn: 0, short: 303, still: [] });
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
    const all = (stage: number) => Object.fromEntries(ids.map((id) => [id, stage]));
    expect(seasonPace(TRACKS, choices({ reached: all(11) }), 4, 55)).toEqual({ kind: "done" });
    expect(seasonPace(TRACKS, choices({ reached: all(11), pass: true }), 4, 55)).toMatchObject({ need: 39 });
    expect(seasonPace(TRACKS, choices({ reached: all(12), pass: true }), 4, 55)).toEqual({ kind: "done" });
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
    const on = withPass(choices({ reached: { [first.id]: 12 }, pass: true }), TRACKS, true);
    expect(on.reached[first.id]).toBe(12);
    const off = withPass(on, TRACKS, false);
    expect(off.pass).toBe(false);
    expect(off.reached[first.id]).toBe(11);
  });
});
