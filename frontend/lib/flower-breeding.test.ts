import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  breedingRoutes,
  hasBreedingPairs,
  pairResults,
  readFlowerBreeding,
  type BreedingPair,
} from "./flower-breeding";

const SEEDS = ["white", "yellow", "teal"];
const isSeed = (color: string) => SEEDS.includes(color);

const LILY: BreedingPair[] = [
  { a: "white", b: "yellow", result: "golden" },
  { a: "teal", b: "teal", result: "mauve" },
  { a: "mauve", b: "mauve", result: "black" },
  { a: "golden", b: "mauve", result: "sunset" },
];

describe("breedingRoutes", () => {
  it("gives a single step when both parents are sold as seed", () => {
    expect(breedingRoutes("golden", LILY, isSeed)).toEqual([
      {
        steps: [{ a: "white", b: "yellow", result: "golden" }],
        seeds: ["white", "yellow"],
        unknown: [],
      },
    ]);
  });

  it("walks back through bred parents and lists each step once", () => {
    const [route] = breedingRoutes("black", LILY, isSeed);
    expect(route.steps).toEqual([
      { a: "teal", b: "teal", result: "mauve" },
      { a: "mauve", b: "mauve", result: "black" },
    ]);
    expect(route.seeds).toEqual(["teal"]);
  });

  it("orders steps so every parent is bred before it is used", () => {
    const [route] = breedingRoutes("sunset", LILY, isSeed);
    expect(route.steps.map((step) => step.result)).toEqual(["golden", "mauve", "sunset"]);
    expect(route.seeds).toEqual(["white", "yellow", "teal"]);
    expect(route.unknown).toEqual([]);
  });

  it("returns every recipe for a color that has more than one", () => {
    const pairs = [...LILY, { a: "yellow", b: "teal", result: "golden" }];
    const routes = breedingRoutes("golden", pairs, isSeed);
    expect(routes.map((route) => route.seeds)).toEqual([
      ["white", "yellow"],
      ["yellow", "teal"],
    ]);
  });

  it("counts a mirrored pair as the same recipe", () => {
    const pairs = [...LILY, { a: "yellow", b: "white", result: "golden" }];
    expect(breedingRoutes("golden", pairs, isSeed)).toHaveLength(1);
  });

  it("returns nothing for a color nobody has a recipe for", () => {
    expect(breedingRoutes("rainbow", LILY, isSeed)).toEqual([]);
    expect(breedingRoutes("white", LILY, isSeed)).toEqual([]);
  });

  it("names a bred parent that has no known recipe", () => {
    const pairs = [{ a: "white", b: "mystery", result: "ghost" }];
    expect(breedingRoutes("ghost", pairs, isSeed)).toEqual([
      {
        steps: [{ a: "white", b: "mystery", result: "ghost" }],
        seeds: ["white"],
        unknown: ["mystery"],
      },
    ]);
  });

  it("lists only the seeds a route really uses when two parents share an ancestor with two recipes", () => {
    const shared: BreedingPair[] = [
      { a: "white", b: "yellow", result: "cream" },
      { a: "teal", b: "red", result: "cream" },
      { a: "cream", b: "white", result: "ivory" },
      { a: "cream", b: "yellow", result: "butter" },
      { a: "ivory", b: "butter", result: "pearl" },
    ];
    const routes = breedingRoutes("pearl", shared, (color) =>
      ["white", "yellow", "teal", "red"].includes(color),
    );
    expect(routes).toHaveLength(2);
    expect(routes.map((route) => route.seeds)).toEqual([
      ["white", "yellow"],
      ["teal", "red", "white", "yellow"],
    ]);
    for (const route of routes) {
      expect(route.steps.filter((step) => step.result === "cream")).toHaveLength(1);
      expect(route.steps.at(-1)).toEqual({ a: "ivory", b: "butter", result: "pearl" });
    }
  });

  it("does not hang on cycles", () => {
    const pairs: BreedingPair[] = [
      { a: "b", b: "b", result: "a" },
      { a: "a", b: "a", result: "b" },
      { a: "a", b: "b", result: "a" },
      { a: "c", b: "c", result: "c" },
    ];
    expect(breedingRoutes("a", pairs, isSeed)).toEqual([
      { steps: [{ a: "b", b: "b", result: "a" }], seeds: [], unknown: ["b"] },
    ]);
    expect(breedingRoutes("c", pairs, isSeed)).toEqual([]);
  });

  it("stays bounded on a dense tangle of recipes", () => {
    const colors = Array.from({ length: 14 }, (_, index) => `c${index}`);
    const pairs: BreedingPair[] = [];
    for (const result of colors) {
      for (const a of colors) {
        for (const b of colors) pairs.push({ a, b, result });
      }
    }
    const started = Date.now();
    const routes = breedingRoutes("c0", pairs, isSeed, 5);
    expect(routes.length).toBeLessThanOrEqual(5);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe("pairResults", () => {
  it("finds what two parents make in either order", () => {
    expect(pairResults(LILY, "yellow", "white")).toEqual(["golden"]);
    expect(pairResults(LILY, "white", "yellow")).toEqual(["golden"]);
    expect(pairResults(LILY, "teal", "teal")).toEqual(["mauve"]);
  });

  it("returns nothing for an unknown pairing", () => {
    expect(pairResults(LILY, "white", "teal")).toEqual([]);
  });
});

const TABLE: DataTable = {
  title: { eng: "Flower breeding" },
  sections: [
    {
      id: "pairs",
      title: { eng: "Breeding pairs" },
      columns: [],
      rows: [
        {
          species: { eng: "Garden Lily" },
          parentA: [{ name: { eng: "White Lily" }, ref: "forage.1" }],
          parentB: [{ name: { eng: "Yellow Lily" } }],
          result: [{ name: { eng: "Golden Yellow Lily" }, ref: "forage.3" }],
        },
      ],
    },
    {
      id: "colours",
      title: { eng: "Colors" },
      columns: [],
      rows: [
        {
          species: { eng: "Lily", jpn: "ユリ" },
          colour: [{ name: { eng: "White Lily" }, ref: "forage.1" }],
          tier: { eng: "Common" },
          seed: [{ name: { eng: "White Lily Seeds" } }],
        },
        {
          species: { eng: "Lily", jpn: "ユリ" },
          colour: [{ name: { eng: "Yellow Lily" } }],
          tier: { eng: "Common" },
          seed: [{ name: { eng: "Yellow Lily Seeds" } }],
        },
        {
          species: { eng: "Lily", jpn: "ユリ" },
          colour: [{ name: { eng: "Golden Yellow Lily" }, ref: "forage.3" }],
          tier: { eng: "Uncommon" },
        },
        {
          species: { eng: "Petunia" },
          colour: [{ name: { eng: "Pink Petunia" } }],
          tier: { eng: "Uncommon" },
        },
      ],
    },
  ],
};

describe("readFlowerBreeding", () => {
  it("groups colors and pairs by species, even when a pair row names the species differently", () => {
    const book = readFlowerBreeding(TABLE);
    const [lily, petunia] = book;
    expect(book).toHaveLength(2);
    expect(lily.name).toEqual({ eng: "Lily", jpn: "ユリ" });
    expect(lily.colors.map((color) => [color.key, color.seed])).toEqual([
      ["white lily", true],
      ["yellow lily", true],
      ["golden yellow lily", false],
    ]);
    expect(lily.pairs).toEqual([{ a: "white lily", b: "yellow lily", result: "golden yellow lily" }]);
    expect(petunia.pairs).toEqual([]);
    expect(petunia.colors).toHaveLength(1);
  });

  it("copes with a table that has no pairs section, or no table", () => {
    const colorsOnly = { ...TABLE, sections: TABLE.sections.slice(1) };
    expect(hasBreedingPairs(TABLE)).toBe(true);
    expect(hasBreedingPairs(colorsOnly)).toBe(false);
    expect(hasBreedingPairs(null)).toBe(false);
    expect(readFlowerBreeding(colorsOnly)[0].pairs).toEqual([]);
    expect(readFlowerBreeding(null)).toEqual([]);
  });
});
