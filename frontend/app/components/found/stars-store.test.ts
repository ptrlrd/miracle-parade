import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUND_STORAGE_KEY, readFound, readFoundPending, setFound } from "./found-store";
import {
  STARS_PENDING_KEY,
  STARS_STORAGE_KEY,
  chooseStars,
  clearStarsPending,
  flipRadiant,
  higherMark,
  nextLevel,
  queueStarMerges,
  readStars,
  readStarsPending,
  starChanges,
  stepStars,
  tallyStars,
  withStarsPending,
} from "./stars-store";

const items = new Map<string, string>();

function fakeWindow() {
  items.clear();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    },
    dispatchEvent: () => true,
  });
}

const OLD_FOUND = {
  "critter.goldfish": "critter",
  "critter.sardine": "critter",
  "neighbor.mochi": "neighbor",
};

describe("star marks kept beside found marks", () => {
  beforeEach(fakeWindow);

  it("reads a browser saved by the version without stars: every mark found, no stars, nothing queued", () => {
    items.set(FOUND_STORAGE_KEY, JSON.stringify(OLD_FOUND));
    expect(readFound()).toEqual(OLD_FOUND);
    expect(readStars()).toEqual({});
    expect(readStarsPending()).toEqual({});
  });

  it("ignores damaged star data without touching found", () => {
    items.set(FOUND_STORAGE_KEY, JSON.stringify(OLD_FOUND));
    items.set(
      STARS_STORAGE_KEY,
      JSON.stringify({
        ok: { level: 2, radiant: false },
        tooHigh: { level: 4, radiant: false },
        text: { level: "3", radiant: false },
        empty: { level: 0, radiant: false },
        flag: { level: 1 },
      }),
    );
    expect(readStars()).toEqual({ ok: { level: 2, radiant: false } });
    items.set(STARS_STORAGE_KEY, "{not json");
    expect(readStars()).toEqual({});
    expect(readFound()).toEqual(OLD_FOUND);
  });

  it("choosing stars on a creature not yet found marks it found and keeps every old mark", () => {
    items.set(FOUND_STORAGE_KEY, JSON.stringify(OLD_FOUND));
    chooseStars("critter.koi", { level: 3, radiant: false });
    expect(readFound()).toEqual({ ...OLD_FOUND, "critter.koi": "critter" });
    expect(readStars()).toEqual({ "critter.koi": { level: 3, radiant: false } });
    expect(readFoundPending()).toEqual({ "critter.koi": { op: "add", kind: "critter" } });
    expect(readStarsPending()).toEqual({ "critter.koi": { level: 3, radiant: false, mode: "set" } });
  });

  it("clearing stars does not mark found and leaves the found mark alone", () => {
    items.set(FOUND_STORAGE_KEY, JSON.stringify(OLD_FOUND));
    chooseStars("critter.goldfish", { level: 2, radiant: true });
    chooseStars("critter.goldfish", { level: 0, radiant: false });
    expect(readStars()).toEqual({});
    expect(readFound()).toEqual(OLD_FOUND);
    chooseStars("critter.koi", { level: 0, radiant: false });
    expect(readFound()).toEqual(OLD_FOUND);
  });

  it("unmarking found keeps the stars so marking it again restores them", () => {
    chooseStars("critter.sardine", { level: 3, radiant: true });
    setFound("critter.sardine", "critter", false);
    expect(readStars()["critter.sardine"]).toEqual({ level: 3, radiant: true });
    setFound("critter.sardine", "critter", true);
    expect(readFound()["critter.sardine"]).toBe("critter");
    expect(readStars()["critter.sardine"]).toEqual({ level: 3, radiant: true });
  });

  it("merges the higher level and Radiant from either side", () => {
    expect(higherMark({ level: 3, radiant: false }, { level: 2, radiant: true })).toEqual({ level: 3, radiant: true });
    expect(higherMark(undefined, { level: 1, radiant: false })).toEqual({ level: 1, radiant: false });
  });

  it("on first sign-in queues only the local stars that the account lacks or has lower", () => {
    items.set(
      STARS_STORAGE_KEY,
      JSON.stringify({
        same: { level: 2, radiant: false },
        higher: { level: 3, radiant: false },
        lower: { level: 1, radiant: false },
        radiantOnly: { level: 1, radiant: true },
        fresh: { level: 2, radiant: true },
      }),
    );
    const server = {
      same: { level: 2, radiant: false },
      higher: { level: 1, radiant: true },
      lower: { level: 3, radiant: false },
      radiantOnly: { level: 1, radiant: false },
    } as const;
    queueStarMerges(readStars(), server);
    expect(Object.keys(readStarsPending()).sort()).toEqual(["fresh", "higher", "radiantOnly"]);
    expect(withStarsPending(server, readStarsPending())).toEqual({
      same: { level: 2, radiant: false },
      higher: { level: 3, radiant: true },
      lower: { level: 3, radiant: false },
      radiantOnly: { level: 1, radiant: true },
      fresh: { level: 2, radiant: true },
    });
  });

  it("lays waiting changes over the account's stars: a set wins, a clear removes", () => {
    const server = { a: { level: 3, radiant: true }, b: { level: 1, radiant: false } } as const;
    const pending = {
      a: { level: 0, radiant: false, mode: "set" },
      b: { level: 2, radiant: false, mode: "set" },
      c: { level: 1, radiant: false, mode: "set" },
    } as const;
    expect(withStarsPending(server, pending)).toEqual({
      b: { level: 2, radiant: false },
      c: { level: 1, radiant: false },
    });
    expect(withStarsPending(undefined, {})).toEqual({});
  });

  it("splits changes into sets and merges up to a limit", () => {
    const pending = {
      a: { level: 1, radiant: false, mode: "set" },
      b: { level: 3, radiant: true, mode: "merge" },
      c: { level: 2, radiant: false, mode: "set" },
    } as const;
    expect(starChanges(pending)).toEqual({
      set: { a: { level: 1, radiant: false }, c: { level: 2, radiant: false } },
      merge: { b: { level: 3, radiant: true } },
    });
    expect(Object.keys(starChanges(pending, 2).set)).toEqual(["a"]);
  });

  it("clears only the changes that did not move on while they were sent", () => {
    chooseStars("critter.a", { level: 1, radiant: false });
    chooseStars("critter.b", { level: 2, radiant: false });
    const sent = readStarsPending();
    chooseStars("critter.b", { level: 3, radiant: false });
    clearStarsPending(sent);
    expect(readStarsPending()).toEqual({ "critter.b": { level: 3, radiant: false, mode: "set" } });
    expect(items.get(STARS_PENDING_KEY)).toBeDefined();
  });

  it("tallies 3 stars and Radiant apart, and only for marks that are found", () => {
    const found = { a: "critter", b: "critter", c: "critter", other: "critter" };
    const stars = {
      a: { level: 3, radiant: true },
      b: { level: 3, radiant: false },
      c: { level: 0, radiant: true },
      lost: { level: 3, radiant: true },
      other: { level: 3, radiant: true },
    } as const;
    expect(tallyStars(["a", "b", "c", "lost", "never"], found, stars)).toEqual({ found: 3, threeStars: 2, radiant: 2 });
    expect(tallyStars(["a"], {}, stars)).toEqual({ found: 0, threeStars: 0, radiant: 0 });
  });

  it("turns Radiant on and off without touching the stars, and saves both", () => {
    const id = "critter.koi";
    const mark = () => readStars()[id];
    chooseStars(id, { level: 2, radiant: false });
    chooseStars(id, flipRadiant(mark()));
    expect(mark()).toEqual({ level: 2, radiant: true });
    expect(readStarsPending()[id]).toEqual({ level: 2, radiant: true, mode: "set" });
    chooseStars(id, flipRadiant(mark()));
    expect(mark()).toEqual({ level: 2, radiant: false });
  });

  it("steps the stars through a full round without touching Radiant", () => {
    const id = "critter.koi";
    chooseStars(id, { level: 1, radiant: true });
    const seen = [2, 3, 0, 1].map(() => {
      chooseStars(id, stepStars(readStars()[id]));
      return readStars()[id];
    });
    expect(seen).toEqual([2, 3, 0, 1].map((level) => ({ level, radiant: true })));
  });

  it("cycles 1, 2, 3 and back to none", () => {
    expect([0, 1, 2, 3].map((level) => nextLevel(level as 0 | 1 | 2 | 3))).toEqual([1, 2, 3, 0]);
  });
});
