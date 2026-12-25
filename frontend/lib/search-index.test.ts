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

  it("ignores quotes around what is typed, typos and numbers included", () => {
    for (const typed of ['"tomato"', "“tomato”", "'tomato'", "«tomato»", "「tomato」", '"tomoto"']) {
      expect(names(typed)).toEqual(["Tomato"]);
    }
    expect(names('"park bench"')).toEqual(["Park Bench"]);
    expect(names('""')).toEqual([]);
  });

  it("counts edits up to the limit", () => {
    expect(withinTypos("bench", "bemch", 1)).toBe(true);
    expect(withinTypos("bench", "beach", 1)).toBe(true);
    expect(withinTypos("bench", "branch", 1)).toBe(false);
  });

  describe("by number", () => {
    const numbered = prepareIndex([
      { id: "clothing.60377", kind: "clothing", slug: "sun-hat", name: "Sun Hat", catalogNo: 71 },
      { id: "clothing.603770", kind: "clothing", slug: "long-coat", name: "Long Coat", catalogNo: 72 },
      { id: "furniture.1965", kind: "furniture", slug: "lamp", name: "Lamp", catalogNo: 71 },
      { id: "furniture.2000", kind: "furniture", slug: "table-2000", name: "Table 603", catalogNo: 5 },
      { id: "crop.sprout", kind: "crop", slug: "sprout", name: "Sprout", catalogNo: 0 },
    ]);
    const run = (query: string) =>
      searchIndex(numbered, query, 10).flatMap((group) =>
        group.results.map((result) => `${result.name}:${result.matchedBy ?? "-"}`),
      );

    it("reads a number in quotes", () => {
      expect(run('"60377"')).toEqual(run("60377"));
    });

    it("puts the exact item ID first, then IDs that start with it", () => {
      expect(run("60377")).toEqual(["Sun Hat:id", "Long Coat:id"]);
    });

    it("ranks name matches above ID prefix matches", () => {
      expect(run("603")).toEqual(["Table 603:-", "Sun Hat:id", "Long Coat:id"]);
    });

    it("uses names only for a single digit", () => {
      expect(run("1")).toEqual([]);
      expect(run("6")).toEqual(["Table 603:-"]);
    });

    it("matches the collection number only with a hash", () => {
      expect(run("#71")).toEqual(["Sun Hat:catalog", "Lamp:catalog"]);
      expect(run("#9")).toEqual([]);
    });

    it("finds a name that contains digits by its name", () => {
      expect(run("table 603")).toEqual(["Table 603:-"]);
    });

    it("does not tag name matches", () => {
      expect(run("lamp")).toEqual(["Lamp:-"]);
    });
  });
});

describe("names matched whatever the spaces, hyphens, apostrophes and accents", () => {
  const entry = (id: string, name: string, description = "") => ({
    id: `critter.${id}`,
    kind: "critter" as const,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name,
    catalogNo: Number(id),
    description,
  });
  const index = prepareIndex([
    entry("41006", "Mosquitofish"),
    entry("52001", "Veggie Stir-Fry"),
    entry("52002", "Granny's Veggie Fried Rice"),
    entry("41007", "Channel Catfish"),
    entry("52003", "Crème Brûlée"),
    entry("63001", "Mosquito Net", "Keeps the mosquito fish away."),
  ]);
  const found = (query: string) => searchIndex(index, query, 10).flatMap((group) => group.results.map((hit) => hit.name));

  it.each([
    ["mosquito fish", "Mosquitofish"],
    ["mosquito-fish", "Mosquitofish"],
    ["stirfry", "Veggie Stir-Fry"],
    ["stir fry", "Veggie Stir-Fry"],
    ["grannys", "Granny's Veggie Fried Rice"],
    ["rice veggie", "Granny's Veggie Fried Rice"],
    ["cat fish", "Channel Catfish"],
    ["creme brulee", "Crème Brûlée"],
  ])("finds %s", (query, expected) => {
    expect(found(query)).toContain(expected);
  });

  it("ranks a name match before a description match", () => {
    const hits = found("mosquito fish");
    expect(hits.indexOf("Mosquitofish")).toBeLessThan(hits.indexOf("Mosquito Net"));
  });

  it("leaves very short queries alone", () => {
    expect(found("ve")).not.toContain("Channel Catfish");
  });
});

describe("a wood and the tree it comes from", () => {
  const plant = (id: string, slug: string, name: string, more: Partial<IndexEntry> = {}): IndexEntry => ({
    id: `forage.${id}`,
    kind: "forage",
    slug,
    name,
    catalogNo: Number(id),
    ...more,
  });
  const woods = prepareIndex([
    plant("1", "resin", "Resin", { description: "Smells of welcoming pine wood." }),
    plant("432", "welcoming-pine", "Welcoming Pine", { drops: ["Frostpine Wood"] }),
    plant("774", "frostpine-wood", "Frostpine Wood", {
      from: ["Welcoming Pine"],
      description: "Golden wood with a scent of pine resin.",
    }),
    plant("758", "broken-wood", "Broken Wood", { fromKinds: 11 }),
    plant("775", "holz", "Tannenholz", { alt: "Fir Wood", from: ["Tanne"], fromAlt: ["Fir"] }),
    plant("776", "matsu", "雪松の木材", { alt: "Snow Wood", from: ["迎客松"], fromAlt: ["Greeting Pine"] }),
  ]);
  const hits = (query: string) => searchIndex(woods, query, 9).flatMap((group) => group.results);
  const slugs = (query: string) => hits(query).map((hit) => hit.slug);

  it("is found by the tree's name, above descriptions and below the tree", () => {
    expect(slugs("welcoming pine wood")).toEqual(["frostpine-wood", "resin"]);
    expect(slugs("welcoming pine")).toEqual(["welcoming-pine", "frostpine-wood", "resin"]);
  });

  it("is found in the page's language and in English", () => {
    expect(slugs("tanne")).toContain("holz");
    expect(slugs("greeting pine")).toEqual(["matsu"]);
    expect(slugs("迎客松")).toEqual(["matsu"]);
  });

  it("needs a word of the tree, and is not matched by half a word", () => {
    expect(slugs("coming")).not.toContain("frostpine-wood");
    expect(slugs("metal wood")).toEqual([]);
  });

  it("carries the second line of each result", () => {
    expect(hits("welcoming pine")[0].drops).toEqual(["Frostpine Wood"]);
    expect(hits("frostpine")[0].from).toEqual(["Welcoming Pine"]);
    expect(hits("broken")[0].fromKinds).toBe(11);
  });
});
