import { describe, expect, it } from "vitest";
import {
  BEET,
  CARP,
  CRAB,
  MEAT,
  MILK,
  OATS,
  RARE_CARP,
  RARE_BEET,
  SHRIMP,
  TOMATO,
  TROUT,
  ENTITIES,
  WOOD,
  craft,
  dish,
} from "./cook-list-fixtures";
import { buildCookList, type CookPicks } from "./cook-list";
import { buildRecipeFinder, covers, matchRecipe, shareHeld, type RecipeNeed } from "./recipe-finder";

const RECIPES = [
  dish("1", "Seabreeze Lobster Stew", "Lobster (Rare) + Freshwater Fish + Shellfish + Mushroom"),
  dish("2", "Crystal Fish Rice", "Freshwater Fish (Rare) + Rice + Vegetables"),
  dish("3", "Tomato Braised Fish", "Tomato + Freshwater Fish"),
  dish("4", "Homestyle Medley", "Vegetable / Meat Dish + Vegetable / Meat Dish"),
  dish("5", "Rare Medley", "Vegetable Meat Dish (Rare) + Vegetable / Meat Dish"),
  dish("6", "Fish Supper", "Fish + Grains"),
  dish("7", "Crab Platter", "Seafood + Crab"),
  dish("8", "Milk Toast", "Milk + Grains"),
  craft("9", "DIY Bench", [{ entity: WOOD, qty: 5 }]),
];

const finder = buildRecipeFinder({ recipes: RECIPES, entities: ENTITIES, cooking: null, locale: "eng" });
const groups = new Map(finder.ingredients.map((item) => [item.key, item]));

function listFor(recipes: Record<string, number>, held: Record<string, number>) {
  const picks: CookPicks = Object.fromEntries(
    Object.entries(recipes).map(([name, servings]) => [
      finder.recipes.find((each) => each.name === name)!.key,
      { name, servings },
    ]),
  );
  const list = buildCookList({ picks, finder, held });
  const label = (name: string, grade?: number) => `${name}${grade ? ` #${grade}` : ""}`;
  const toGet = Object.fromEntries(
    list.sections
      .flatMap((section) => Object.values(section.toGet).flat())
      .map((line) => [label(line.names.join("/"), line.grade), line.left]),
  );
  const covered = list.sections
    .flatMap((section) => section.covered)
    .map((line) => label(line.names.join("/"), line.grade));
  return { toGet, covered, things: list.things };
}

describe("which line a held item goes to", () => {
  it("spends a Rare fish on the Rare line, not on any freshwater fish", () => {
    for (const recipes of [
      { "Seabreeze Lobster Stew": 1, "Crystal Fish Rice": 1 },
      { "Crystal Fish Rice": 1, "Seabreeze Lobster Stew": 1 },
    ]) {
      const list = listFor(recipes, { [RARE_CARP.id]: 1 });
      expect(list.covered).toEqual(["Freshwater Fish #2"]);
      expect(list.toGet["Freshwater Fish"]).toBe(1);
      expect(list.things).toBe(6);
    }
  });

  it("spends a Tomato on the Tomato line, not on any vegetable", () => {
    for (const recipes of [
      { "Crystal Fish Rice": 1, "Tomato Braised Fish": 1 },
      { "Tomato Braised Fish": 1, "Crystal Fish Rice": 1 },
    ]) {
      const list = listFor(recipes, { [TOMATO.id]: 1 });
      expect(list.covered).toEqual(["Tomato"]);
      expect(list.toGet.Vegetables).toBe(1);
      expect(list.things).toBe(4);
    }
  });

  it("gives the second Tomato to the vegetable line", () => {
    const list = listFor({ "Crystal Fish Rice": 1, "Tomato Braised Fish": 1 }, { [TOMATO.id]: 2 });
    expect(list.covered.sort()).toEqual(["Tomato", "Vegetables"]);
  });

  it("fills a narrow group before a wide one, and Produce or Meat last", () => {
    const list = listFor({ "Homestyle Medley": 1, "Fish Supper": 1, "Tomato Braised Fish": 1 }, { [CARP.id]: 1 });
    expect(list.covered).toEqual(["Freshwater Fish"]);
    const two = listFor({ "Homestyle Medley": 1, "Fish Supper": 1, "Tomato Braised Fish": 1 }, { [CARP.id]: 2 });
    expect(two.covered.sort()).toEqual(["Fish", "Freshwater Fish"]);
    const crab = listFor({ "Crab Platter": 1 }, { [CRAB.id]: 1 });
    expect(crab.covered).toEqual(["Crab"]);
  });

  it("fills a Rare Produce or Meat slot after every other line but before the plain one", () => {
    const list = listFor({ "Rare Medley": 1 }, { [RARE_BEET.id]: 1 });
    expect(list.covered).toHaveLength(1);
    expect(list.covered[0]).toContain("#2");
    expect(listFor({ "Rare Medley": 1, "Crystal Fish Rice": 1 }, { [RARE_BEET.id]: 1 }).covered).toEqual(["Vegetables"]);
  });

  it("keeps an item off the specific line when another held item is the only one that fits there", () => {
    const list = listFor({ "Tomato Braised Fish": 1, "Crystal Fish Rice": 1 }, { [TOMATO.id]: 1, [BEET.id]: 1 });
    expect(list.covered.sort()).toEqual(["Tomato", "Vegetables"]);
    const rare = listFor(
      { "Crystal Fish Rice": 1, "Tomato Braised Fish": 1 },
      { [CARP.id]: 1, [RARE_CARP.id]: 1 },
    );
    expect(rare.covered.sort()).toEqual(["Freshwater Fish", "Freshwater Fish #2"]);
  });

  it("counts materials by amount: DIY Bench five times with one Broken Wood", () => {
    expect(listFor({ "DIY Bench": 5 }, { [WOOD.id]: 1 })).toEqual({
      toGet: { "Broken Wood": 24 },
      covered: [],
      things: 24,
    });
    expect(listFor({ "DIY Bench": 5 }, { [WOOD.id]: 25 }).things).toBe(0);
  });
});

describe("the list and the recipe cards", () => {
  it("agree on what one recipe still needs, for every recipe and many ways to hold things", () => {
    const pool = [TOMATO, BEET, RARE_BEET, CARP, RARE_CARP, TROUT, CRAB, SHRIMP, MEAT, MILK, OATS, WOOD];
    for (const recipe of finder.recipes) {
      for (let mask = 0; mask < 1 << pool.length; mask += 37) {
        const held = Object.fromEntries(
          pool.flatMap((item, at) => (mask & (1 << at) ? [[item.id, 1 + (at % 3)]] : [])),
        );
        const card = matchRecipe(recipe, held, groups).missing.reduce((sum, each) => sum + each.short, 0);
        const sheet = buildCookList({ picks: { [recipe.key]: { servings: 1, name: recipe.name } }, finder, held });
        expect(sheet.things, `${recipe.name} ${mask}`).toBe(card);
      }
    }
  });
});

function fewestShort(needs: readonly RecipeNeed[], held: Record<string, number>): number {
  const units = needs.flatMap((need) => Array.from({ length: need.qty }, () => need));
  const left = { ...held };
  const walk = (at: number): number => {
    if (at === units.length) return 0;
    let best = 1 + walk(at + 1);
    for (const key of Object.keys(left)) {
      if (left[key] <= 0 || !covers(units[at], key, groups)) continue;
      left[key] -= 1;
      best = Math.min(best, walk(at + 1));
      left[key] += 1;
    }
    return best;
  };
  return walk(0);
}

describe("leaving the fewest things to get", () => {
  it("matches an exhaustive search on 300 mixed cases", () => {
    let seed = 7;
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * limit);
    };
    const needs = finder.recipes.flatMap((recipe) => recipe.needs);
    const pool = [TOMATO, BEET, RARE_BEET, CARP, RARE_CARP, CRAB, SHRIMP, MEAT, MILK];
    for (let round = 0; round < 300; round += 1) {
      const chosen = Array.from({ length: 4 }, () => ({ ...needs[random(needs.length)], qty: 1 + random(2) }));
      const held = Object.fromEntries(Array.from({ length: 4 }, () => [pool[random(pool.length)].id, 1 + random(2)]));
      const short = shareHeld(chosen, held, groups).short.reduce((sum, each) => sum + each, 0);
      expect(short, JSON.stringify({ chosen, held })).toBe(fewestShort(chosen, held));
    }
  });
});
