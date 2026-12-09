import { describe, expect, it } from "vitest";
import { checkSize, matchCreatures, parseSize, type RecordCreature } from "./catch-records";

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
