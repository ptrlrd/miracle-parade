import { describe, expect, it } from "vitest";
import { prepareIndex, searchIndex, withinTypos, type IndexEntry } from "./search-index";

const ENTRIES: IndexEntry[] = [
  { id: "furniture.1", kind: "furniture", slug: "diy-bench", name: "DIY Bench", catalogNo: 1 },
  { id: "furniture.2", kind: "furniture", slug: "park-bench", name: "Park Bench", catalogNo: 2 },
  { id: "crop.1", kind: "crop", slug: "tomato", name: "Tomato", catalogNo: 1, description: "A red fruit for the bench cook." },
  { id: "neighbor.1", kind: "neighbor", slug: "frostia", name: "フロスティア", alt: "Frostia", catalogNo: 1 },
  { id: "critter.1", kind: "critter", slug: "pale-chub", name: "Pâle Chub", catalogNo: 1, category: "fish" },
];
const index = prepareIndex(ENTRIES);
const names = (query: string) =>
  searchIndex(index, query, 5).flatMap((group) => group.results.map((result) => result.name));

describe("searching the index in the browser", () => {
  it("ranks a name that starts with the query above one that only contains it", () => {
    expect(names("bench")).toEqual(["DIY Bench", "Park Bench", "Tomato"]);
    expect(names("park")).toEqual(["Park Bench"]);
  });

  it("finds an entry by its English name and ignores accents", () => {
    expect(names("frost")).toEqual(["フロスティア"]);
    expect(names("pale")).toEqual(["Pâle Chub"]);
  });

  it("forgives a typo only when nothing matches as typed", () => {
    expect(names("tomoto")).toEqual(["Tomato"]);
    expect(names("frotsia")).toEqual([]);
    expect(names("bemch")).toEqual(["DIY Bench", "Park Bench"]);
    expect(names("zzzz")).toEqual([]);
  });

  it("builds the page address and art from the entry", () => {
    const [group] = searchIndex(index, "chub", 5);
    expect(group.kind).toBe("critter");
    expect(group.results[0].href).toBe("/gallery/pale-chub");
    expect(group.results[0].art).toEqual({ id: "critter.1", kind: "critter", category: "fish" });
  });

  it("counts edits up to the limit", () => {
    expect(withinTypos("bench", "bemch", 1)).toBe(true);
    expect(withinTypos("bench", "beach", 1)).toBe(true);
    expect(withinTypos("bench", "branch", 1)).toBe(false);
  });
});
