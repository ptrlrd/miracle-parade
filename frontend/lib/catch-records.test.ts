import { describe, expect, it } from "vitest";
import {
  beatsBest,
  checkSize,
  findOwn,
  matchCreatures,
  nameChoice,
  parseSize,
  withSaved,
  withoutCreature,
  type RecordCreature,
} from "./catch-records";
import type { OwnCatch } from "./editor-api";

const creature = (id: string, name: string, english = name): RecordCreature => ({
  id,
  slug: id,
  name,
  english,
  category: "fish",
  art: { id, kind: "critter" },
});

describe("catch sizes", () => {
  it("reads sizes with up to two decimals", () => {
    expect(parseSize("80")).toEqual({ ok: true, size: 80 });
    expect(parseSize(" 99.25 ")).toEqual({ ok: true, size: 99.25 });
    expect(parseSize("12,5")).toEqual({ ok: true, size: 12.5 });
    expect(parseSize("12.5 cm")).toEqual({ ok: true, size: 12.5 });
    expect(parseSize(".75")).toEqual({ ok: true, size: 0.75 });
    expect(parseSize("12.")).toEqual({ ok: true, size: 12 });
  });

  it("refuses what is not a size", () => {
    for (const bad of ["", "abc", "-5", "0", "0.00", "1e3", "12.3.4", "10000", "１２"]) {
      expect(parseSize(bad), bad).toEqual({ ok: false, error: "size" });
    }
    expect(parseSize("80.123")).toEqual({ ok: false, error: "decimals" });
  });

  it("holds a size to the known range", () => {
    const range = { min: 60, max: 120 };
    expect(checkSize("120", range)).toEqual({ ok: true, size: 120 });
    expect(checkSize("60", range)).toEqual({ ok: true, size: 60 });
    expect(checkSize("120.01", range)).toEqual({ ok: false, error: "tooBig" });
    expect(checkSize("59.99", range)).toEqual({ ok: false, error: "tooSmall" });
    expect(checkSize("500", null)).toEqual({ ok: true, size: 500 });
    expect(checkSize("x", range)).toEqual({ ok: false, error: "size" });
  });
});

describe("finding a creature", () => {
  const all = [
    creature("a", "Starlit Koi"),
    creature("b", "Calico Koi"),
    creature("c", "Koi Minnow"),
    creature("d", "ニシキゴイ", "Brocade Carp"),
    creature("e", "Émber Firefly"),
  ];

  it("puts names that start with the words first", () => {
    expect(matchCreatures(all, "koi").map((each) => each.id)).toEqual(["c", "a", "b"]);
    expect(matchCreatures(all, "  STAR ").map((each) => each.id)).toEqual(["a"]);
  });

  it("matches the English name and ignores accents", () => {
    expect(matchCreatures(all, "carp").map((each) => each.id)).toEqual(["d"]);
    expect(matchCreatures(all, "ニシキ").map((each) => each.id)).toEqual(["d"]);
    expect(matchCreatures(all, "ember").map((each) => each.id)).toEqual(["e"]);
  });

  it("returns nothing for an empty search and caps the list", () => {
    expect(matchCreatures(all, " ")).toEqual([]);
    expect(matchCreatures(all, "i", 2)).toHaveLength(2);
  });
});

const own = (creature: string, sizeCm: number): OwnCatch => ({
  id: `r-${creature}`,
  creature,
  sizeCm,
  anonymous: false,
  caughtOn: "2026-12-01",
  caughtAt: "2026-12-01T20:00:00Z",
});

describe("own records on a creature page", () => {
  it("finds the record of one creature", () => {
    const list = [own("a", 10), own("b", 20)];
    expect(findOwn(list, "b")?.sizeCm).toBe(20);
    expect(findOwn(list, "c")).toBeNull();
  });

  it("adds a record and replaces the one for the same creature", () => {
    const first = withSaved([own("b", 20)], own("a", 10));
    expect(first.map((record) => record.creature)).toEqual(["a", "b"]);
    const again = withSaved(first, own("a", 12));
    expect(again).toHaveLength(2);
    expect(findOwn(again, "a")?.sizeCm).toBe(12);
  });

  it("removes only the named creature", () => {
    const left = withoutCreature([own("a", 10), own("b", 20)], "a");
    expect(left.map((record) => record.creature)).toEqual(["b"]);
  });

  it("only a bigger size beats the best", () => {
    expect(beatsBest(null, 5)).toBe(true);
    expect(beatsBest(80, 87.5)).toBe(true);
    expect(beatsBest(80, 80)).toBe(false);
    expect(beatsBest(80, 60)).toBe(false);
  });

  it("applies the creature range to the typed size", () => {
    const range = { min: 60, max: 120 };
    expect(checkSize("87,5", range)).toEqual({ ok: true, size: 87.5 });
    expect(checkSize("59", range)).toEqual({ ok: false, error: "tooSmall" });
    expect(checkSize("121", range)).toEqual({ ok: false, error: "tooBig" });
  });
});

describe("nameChoice", () => {
  const own = (anonymous: boolean) => ({ creature: "critter.a", sizeCm: 80, anonymous }) as OwnCatch;

  it("shows the setting of the record and sends nothing until the box is used", () => {
    expect(nameChoice(null, own(true))).toEqual({ shown: true, sent: {} });
    expect(nameChoice(null, own(false))).toEqual({ shown: false, sent: {} });
    expect(nameChoice(null, null)).toEqual({ shown: false, sent: {} });
  });

  it("shows and sends what the player picked", () => {
    expect(nameChoice(false, own(true))).toEqual({ shown: false, sent: { anonymous: false } });
    expect(nameChoice(true, null)).toEqual({ shown: true, sent: { anonymous: true } });
  });
});
