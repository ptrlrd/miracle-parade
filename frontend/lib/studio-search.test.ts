import { describe, expect, it } from "vitest";
import { foldText, matches, searchEntries, sortEntries, type SearchEntry } from "./studio-search";

function entry(key: string, group: string, id: number | null, names: string[], order: number): SearchEntry {
  return { key, kind: group === "sets" ? "set" : "piece", group, id, name: names[0], names, order };
}

const ENTRIES = [
  entry("set:star", "sets", null, ["Realm of Stars"], 0),
  entry("set:cafe", "sets", null, ["Navy Café", "Navy Cafe"], 1),
  entry("60204", "hair", 60204, ["星のカールヘア", "Starry Curls"], 2),
  entry("60310", "top", 60310, ["Étoile Blouse", "Star Blouse"], 3),
  entry("60311", "bottom", 60311, ["Ｓｋｉｒｔ"], 4),
  entry("6031", "bottom", 6031, ["Odd"], 5),
];

describe("foldText", () => {
  it("folds case, accents and full-width forms", () => {
    expect(foldText("  Étoile  BLOUSE ")).toBe("etoile blouse");
    expect(foldText("Ｓｋｉｒｔ")).toBe("skirt");
    expect(foldText("カール")).toBe(foldText("カール"));
  });
});

describe("matches", () => {
  it("finds localized and English names, ignoring accents", () => {
    expect(matches("etoile", ENTRIES[3])).toBe(true);
    expect(matches("star", ENTRIES[3])).toBe(true);
    expect(matches("カール", ENTRIES[2])).toBe(true);
    expect(matches("cafe", ENTRIES[1])).toBe(true);
    expect(matches("skirt", ENTRIES[4])).toBe(true);
    expect(matches("zzz", ENTRIES[4])).toBe(false);
  });

  it("finds ids by prefix", () => {
    expect(matches("6031", ENTRIES[3])).toBe(true);
    expect(matches("60204", ENTRIES[2])).toBe(true);
    expect(matches("6099", ENTRIES[2])).toBe(false);
  });
});

describe("searchEntries", () => {
  const order = ["sets", "hair", "top", "bottom"];

  it("groups sets first, then slots, with a total", () => {
    const found = searchEntries("star", ENTRIES, order);
    expect(found.groups.map((group) => group.group)).toEqual(["sets", "hair", "top"]);
    expect(found.total).toBe(3);
  });

  it("returns only the exact item for a full id", () => {
    expect(searchEntries("6031", ENTRIES, order).groups.flatMap((g) => g.entries.map((e) => e.key))).toEqual([
      "6031",
    ]);
    expect(searchEntries("603", ENTRIES, order).total).toBe(3);
  });

  it("finds nothing for nonsense", () => {
    expect(searchEntries("qqqq", ENTRIES, order)).toEqual({ total: 0, groups: [] });
  });
});

describe("sortEntries", () => {
  it("sorts in game order, by name in the locale, and worn first", () => {
    const pieces = ENTRIES.slice(2);
    expect(sortEntries(pieces, "game", "en", () => false).map((e) => e.key)).toEqual([
      "60204",
      "60310",
      "60311",
      "6031",
    ]);
    expect(sortEntries(pieces, "name", "en", () => false).map((e) => e.key)).toEqual([
      "60310",
      "6031",
      "60311",
      "60204",
    ]);
    expect(sortEntries(pieces, "worn", "en", (e) => e.key === "60311").map((e) => e.key)[0]).toBe("60311");
  });
});
