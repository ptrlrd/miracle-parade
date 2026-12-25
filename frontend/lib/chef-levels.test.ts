import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  buildLevelDishes,
  groupByChefLevel,
  levelAnchor,
  levelRange,
  levelNotes,
  type LevelDish,
} from "./chef-levels";
import { groupArt } from "./ingredient-art";
import type { Crop, Critter, Recipe } from "@/types/game-data";

const base = { description: {}, visibility: "public" as const };

function crop(id: string, name: string, classes: string[], icon = true): Crop {
  return {
    ...base,
    id: `crop.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "crop",
    catalogNo: Number(id),
    name: { eng: name },
    ...(icon ? { icon: `https://cdn.example/${id}.webp` } : {}),
    seasons: [],
    growthDays: { value: null },
    regrows: { value: null },
    seedPrice: { value: null },
    sellPrice: { value: null },
    countsAs: classes.map((each) => ({ key: each.toLowerCase(), name: { eng: each } })),
  };
}

function fish(id: string, name: string, creatureClass: string): Critter {
  return {
    ...base,
    id: `critter.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "critter",
    catalogNo: Number(id),
    name: { eng: name },
    icon: `https://cdn.example/${id}.webp`,
    category: "fish",
    rarity: { value: null },
    sellPrice: { value: null },
    spawn: [],
    creatureClass: { eng: creatureClass },
  };
}

function dish(id: string, name: string, ingredients: string, cookedIn?: { eng: string; jpn?: string }): Recipe {
  return {
    ...base,
    id: `recipe.${id}`,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    kind: "recipe",
    catalogNo: Number(id),
    name: { eng: name },
    icon: `https://cdn.example/${id}.webp`,
    outputQty: 1,
    materials: [],
    unlock: { value: null },
    extra: [
      { label: { eng: "Ingredients" }, value: { eng: ingredients } },
      ...(cookedIn ? [{ label: { eng: "Cooked in" }, value: cookedIn }] : []),
    ],
  };
}

const TOMATO = crop("1", "Tomato", ["Tomato", "Red Vegetable", "Vegetables"]);
const PLUMP_TOMATO = crop("0", "Plump Tomato", ["Tomato", "Vegetables"]);
const APPLE = crop("2", "Apple", ["Fruit", "Red Fruit"]);
const CARP = fish("3", "Carp", "Freshwater Fish");

const SOUP = dish("2010001", "Tomato Soup", "Tomato + Vegetable");
const PIE = dish("2010002", "Apple Pie", "Fruit (Rare) + Wheat");
const STEW = dish("2010003", "Fish Stew", "Fish + Fish", { eng: "Oven · from Chef Level 3", jpn: "オーブン・シェフLv.3から" });
const SECRET = dish("2010004", "Secret Cake", "Fruit / Flower");
const CARD = { ...dish("112519", "Inspo Card: Chair", ""), extra: [] };

const COOKING: DataTable = {
  title: { eng: "Cooking" },
  sections: [
    {
      id: "chef-levels",
      title: { eng: "Chef levels" },
      columns: [],
      rows: [
        {
          level: 1,
          title: { eng: "Slow-Simmer Chef", jpn: "コトコト煮込みシェフ" },
          requirement: null,
          unlocks: { eng: "Can discover Simple Dishes" },
        },
        { level: 2, title: { eng: "Stir-Fry Chef" }, requirement: { eng: "7 dishes discovered" } },
      ],
    },
    {
      id: "dishes",
      title: { eng: "Dishes" },
      columns: [],
      rows: [
        { dish: [{ ref: SOUP.id, name: SOUP.name }], chef: 2, cookware: { eng: "Cooking Pot", jpn: "鍋" }, priceLow: 10, priceHigh: 40 },
        { dish: [{ ref: PIE.id, name: PIE.name }], chef: 1, cookware: { eng: "Oven" }, priceLow: 30 },
        { dish: [{ ref: SECRET.id, name: SECRET.name }], cookware: { eng: "Blender" } },
      ],
    },
  ],
};

const build = (locale: "eng" | "jpn" = "eng") =>
  buildLevelDishes({
    recipes: [SOUP, PIE, STEW, SECRET, CARD],
    entities: [TOMATO, PLUMP_TOMATO, APPLE, CARP],
    cooking: COOKING,
    locale,
  });
const byName = (dishes: LevelDish[], name: string) => dishes.find((each) => each.name === name)!;

describe("reading dishes for the chef level page", () => {
  it("keeps cooking dishes only", () => {
    expect(build().map((each) => each.name).sort()).toEqual([
      "Apple Pie",
      "Fish Stew",
      "Secret Cake",
      "Tomato Soup",
    ]);
  });

  it("takes the level, station and price from the cooking table", () => {
    const soup = byName(build(), "Tomato Soup");
    expect(soup).toMatchObject({
      level: 2,
      station: "Cooking Pot",
      price: { low: 10, high: 40 },
      href: "/recipes/tomato-soup",
      art: { id: SOUP.id, kind: "recipe", icon: SOUP.icon },
    });
    expect(byName(build("jpn"), "Tomato Soup").station).toBe("鍋");
    expect(byName(build(), "Apple Pie").price).toEqual({ low: 30 });
  });

  it("falls back to the Cooked in row for level and station", () => {
    expect(byName(build(), "Fish Stew")).toMatchObject({ level: 3, station: "Oven" });
    expect(byName(build("jpn"), "Fish Stew").station).toBe("オーブン");
    expect(byName(build(), "Fish Stew").price).toBeUndefined();
  });

  it("leaves the level open when nothing records it", () => {
    expect(byName(build(), "Secret Cake")).toMatchObject({ level: null, station: "Blender" });
  });

  it("shows named ingredients with their own art and groups with a member's art", () => {
    const [tomato, vegetable] = byName(build(), "Tomato Soup").needs;
    expect(tomato).toEqual({
      qty: 1,
      parts: [{ key: TOMATO.id, name: "Tomato", group: false, art: { id: TOMATO.id, kind: "crop", icon: TOMATO.icon } }],
    });
    expect(vegetable.parts[0]).toMatchObject({ name: "Vegetable", group: true, art: { id: TOMATO.id } });
    const [fruit, wheat] = byName(build(), "Apple Pie").needs;
    expect(fruit.parts[0]).toMatchObject({ name: "Fruit (Rare)", group: true, art: { id: APPLE.id } });
    expect(wheat.parts[0]).toEqual({ key: "name:wheat", name: "Wheat", group: true });
    const [pair] = byName(build(), "Fish Stew").needs;
    expect(pair).toMatchObject({ qty: 2, parts: [{ name: "Fish", group: true, art: { id: CARP.id } }] });
    expect(byName(build(), "Secret Cake").needs[0].parts.map((part) => part.name)).toEqual(["Flower", "Fruit"]);
  });

  it("picks a plain member before a plump one for a group picture", () => {
    expect(groupArt([PLUMP_TOMATO, TOMATO, CARP]).get("vegetable")?.id).toBe(TOMATO.id);
    expect(groupArt([CARP]).get("fish")?.id).toBe(CARP.id);
    expect(groupArt([crop("9", "Bare", ["Fruit"], false)]).size).toBe(0);
  });
});

describe("grouping by chef level", () => {
  const compare = (a: string, b: string) => a.localeCompare(b);
  const groups = groupByChefLevel(build(), levelNotes(COOKING, "eng"), compare);

  it("orders levels from the lowest and puts unknown levels last", () => {
    expect(groups.map((group) => group.level)).toEqual([1, 2, 3, null]);
    expect(groups.map((group) => group.title)).toEqual(["Slow-Simmer Chef", "Stir-Fry Chef", null, null]);
    expect(groups.map((group) => group.requirement)).toEqual([null, "7 dishes discovered", null, null]);
    expect(groups.at(-1)!.dishes.map((each) => each.name)).toEqual(["Secret Cake"]);
  });

  it("sorts dishes by name inside a level", () => {
    const dishes = [
      { ...byName(build(), "Tomato Soup"), level: 1 },
      { ...byName(build(), "Apple Pie"), level: 1 },
    ];
    expect(groupByChefLevel(dishes, new Map(), compare)[0].dishes.map((each) => each.name)).toEqual([
      "Apple Pie",
      "Tomato Soup",
    ]);
  });

  it("treats a broken level as unknown", () => {
    const odd = [{ ...byName(build(), "Apple Pie"), level: 0 }];
    expect(groupByChefLevel(odd, new Map(), compare)).toMatchObject([{ level: null, title: null, requirement: null }]);
  });

  it("reads level titles in the reader's language", () => {
    expect(levelNotes(COOKING, "jpn").get(1)).toEqual({ title: "コトコト煮込みシェフ", requirement: null, unlocks: "Can discover Simple Dishes" })
    expect(levelNotes(COOKING, "eng").get(1)).toEqual({
      title: "Slow-Simmer Chef",
      requirement: null,
      unlocks: "Can discover Simple Dishes",
    });
    expect(levelNotes(null, "eng").size).toBe(0);
  });

  it("names anchors and the level range", () => {
    expect(levelAnchor(3)).toBe("level-3");
    expect(levelAnchor(null)).toBe("level-other");
    expect(levelAnchor(0)).toBe("level-other");
    expect(levelAnchor(2.5)).toBe("level-other");
    expect(levelAnchor(undefined)).toBe("level-other");
    expect(levelRange(groups)).toEqual({ first: 1, last: 3 });
    expect(levelRange([])).toBeNull();
  });
});
