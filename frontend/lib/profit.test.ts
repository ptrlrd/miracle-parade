import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import { clampQty, dishPrices, matchNames, parseStarPrices, prepareNames, shortKey } from "./profit";

const TEA = { ref: "recipe.2010024", name: { eng: "Fruit Tea" } };
const SOUP = { ref: "recipe.2010027", name: { eng: "Fish Soup" } };
const OLD_SOUP = { ref: "recipe.2010028", name: { eng: "Placeholder Soup" } };
const FEAST = { ref: "recipe.2040020", name: { eng: "Miracle Feast Stew" } };

const COOKING: DataTable = {
  title: { eng: "Cooking" },
  sections: [
    {
      id: "dishes",
      title: { eng: "All dishes" },
      columns: [],
      rows: [
        { dish: [TEA], priceLow: 4, priceHigh: 30 },
        { dish: [SOUP], priceLow: 28 },
        { dish: [OLD_SOUP], price: 10 },
        { dish: [FEAST], priceLow: 200, priceHigh: 200 },
      ],
    },
    {
      id: "miracle-feasts",
      title: { eng: "Miracle Feasts" },
      columns: [],
      rows: [{ feast: [FEAST], price: 200 }],
    },
  ],
};

describe("reading sell prices", () => {
  it("reads one price per star grade", () => {
    expect(parseStarPrices("★ 35 · ★★ 39 · ★★★ 45")).toEqual([35, 39, 45]);
    expect(parseStarPrices("★ 1,200")).toEqual([1200]);
    expect(parseStarPrices("★★ 39")).toEqual([]);
    expect(parseStarPrices("")).toEqual([]);
  });

  it("takes dish prices from the cooking table", () => {
    expect(dishPrices(COOKING)).toEqual(
      new Map([
        [FEAST.ref, { low: 200, high: 200, fixed: true }],
        [TEA.ref, { low: 4, high: 30, fixed: false }],
        [SOUP.ref, { low: 28, fixed: false }],
      ]),
    );
    expect(dishPrices(null).size).toBe(0);
  });

  it("drops the kind from an id", () => {
    expect(shortKey("crop.30220")).toBe("30220");
    expect(shortKey("30220")).toBe("30220");
  });

  it("keeps a quantity between one and the most allowed", () => {
    expect(clampQty(0)).toBe(1);
    expect(clampQty(2.9)).toBe(2);
    expect(clampQty(Number.NaN)).toBe(1);
    expect(clampQty(99999)).toBe(9999);
    expect(clampQty(50, 20)).toBe(20);
  });
});

describe("finding things by name", () => {
  const index = prepareNames([
    { name: "Calico Koi", category: "fish" },
    { name: "Tomato", category: "crop" },
    { name: "Blueberry", category: "crop" },
    { name: "Miracle Feast Stew", category: "dish" },
  ]);

  it("matches names by every typed word, best match first", () => {
    expect(matchNames(index, "").length).toBe(4);
    expect(matchNames(index, "KOI").map((each) => each.name)).toEqual(["Calico Koi"]);
    expect(matchNames(index, "feast mir").map((each) => each.name)).toEqual(["Miracle Feast Stew"]);
    expect(matchNames(index, "t").map((each) => each.name).slice(0, 1)).toEqual(["Tomato"]);
    expect(matchNames(index, "", (each) => each.category === "crop").map((each) => each.name)).toEqual([
      "Tomato",
      "Blueberry",
    ]);
    expect(matchNames(index, "zzz")).toEqual([]);
  });
});

describe("matching names without spaces, hyphens or apostrophes", () => {
  const index = prepareNames([
    { name: "Mosquitofish" },
    { name: "Veggie Stir-Fry" },
    { name: "Granny's Veggie Fried Rice" },
    { name: "Channel Catfish" },
  ]);
  const found = (query: string) => matchNames(index, query).map((item) => item.name);

  it("finds a name from the words in any order and any spelling of the joins", () => {
    expect(found("mosquito fish")).toEqual(["Mosquitofish"]);
    expect(found("stirfry")).toEqual(["Veggie Stir-Fry"]);
    expect(found("grannys")).toEqual(["Granny's Veggie Fried Rice"]);
    expect(found("rice veggie")).toEqual(["Granny's Veggie Fried Rice"]);
    expect(found("cat fish")).toEqual(["Channel Catfish"]);
  });

  it("still puts an exact name first", () => {
    expect(found("catfish")[0]).toBe("Channel Catfish");
  });
});
