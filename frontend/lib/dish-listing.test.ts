import { describe, expect, it } from "vitest";
import { applyState, defaultState, offeredOptions } from "@/app/components/browse/state";
import type { Crop, Recipe } from "@/types/game-data";
import { buildDishListing, partLabel, slugify } from "./dish-listing";
import { buildBrowseData, DIRECTORIES, dishUnlock, type BrowseContext, type DirectoryDef } from "./browse-config";

const base = { description: {}, visibility: "public" as const };

function crop(id: string, name: string, classes: string[]): Crop {
  return {
    ...base,
    id: `crop.${id}`,
    slug: slugify(name),
    kind: "crop",
    catalogNo: Number(id),
    name: { eng: name },
    icon: `https://cdn.example/${id}.webp`,
    seasons: [],
    growthDays: { value: null },
    regrows: { value: null },
    seedPrice: { value: null },
    sellPrice: { value: null },
    countsAs: classes.map((each) => ({ key: slugify(each), name: { eng: each } })),
  };
}

function dish(id: string, name: string, ingredients: string, extra: { label: string; value: string }[] = []): Recipe {
  return {
    ...base,
    id: `recipe.${id}`,
    slug: slugify(name),
    kind: "recipe",
    catalogNo: Number(id),
    name: { eng: name },
    icon: `https://cdn.example/${id}.webp`,
    outputQty: 1,
    materials: [],
    unlock: { value: null },
    extra: [
      { label: { eng: "Ingredients" }, value: { eng: ingredients } },
      ...extra.map((row) => ({ label: { eng: row.label }, value: { eng: row.value } })),
    ],
  };
}

const BOARD = {
  ...base,
  id: "recipe.112519",
  slug: "inspo-card-board",
  kind: "recipe",
  catalogNo: 1,
  name: { eng: "Inspo Card: Board" },
  outputQty: 1,
  materials: [{ item: { kind: "crop", id: "crop.1" }, qty: 4 }],
  unlock: { value: null },
} as Recipe;

const TOMATO = crop("1", "Tomato", ["Tomato", "Vegetables"]);
const APPLE = crop("2", "Apple", ["Fruit"]);
const SOUP = dish("2010001", "Tomato Soup", "Tomato + Vegetables", [{ label: "Cooked in", value: "Pot · from Chef Level 3" }]);
const PIE = dish("2010002", "Apple Pie", "Fruit (Rare) / Flower + Apple + Apple", [{ label: "Recipe", value: "Secret recipe" }]);
const BARE = dish("2010003", "Mystery Plate", "Egg", []);

const recipes = [SOUP, PIE, BARE, BOARD];
const entities = [TOMATO, APPLE];

describe("dish listing", () => {
  const listing = buildDishListing({ recipes, entities, locale: "eng" });

  it("lists only dishes and keeps crafting recipes out", () => {
    expect([...listing.keys()].sort()).toEqual([SOUP.id, PIE.id, BARE.id].sort());
  });

  it("links a named item to its page and a category to the gallery class", () => {
    const [tomato, vegetables] = listing.get(SOUP.id)!.needs.map((need) => need.parts[0]);
    expect(tomato.href).toBe("/gallery/tomato");
    expect(vegetables.href).toBe("/gallery?class=vegetables");
    expect(vegetables.facet).toBe("vegetable");
  });

  it("keeps alternatives in one need and counts repeats", () => {
    const needs = listing.get(PIE.id)!.needs;
    expect(needs[0].parts.map((part) => partLabel(part.label))).toEqual(["Flower", "Fruit"]);
    expect(needs.find((need) => need.parts[0].facet === "apple")?.qty).toBe(2);
  });

  it("leaves a category with no known class unlinked", () => {
    const egg = listing.get(BARE.id)!.needs[0].parts[0];
    expect(egg.href).toBeUndefined();
    expect(egg.facet).toBe("egg");
  });

  it("reads the chef level and the secret recipe note", () => {
    expect(listing.get(SOUP.id)!.source).toEqual({ level: 3, secret: null, obtained: null });
    expect(listing.get(PIE.id)!.source).toEqual({ level: null, secret: "Secret recipe", obtained: null });
  });
});

describe("dish unlock text", () => {
  const ctx = { t: (key: string, values?: Record<string, string | number>) => `${key}:${values?.level ?? ""}` };

  it("names the chef level and links to its group", () => {
    expect(dishUnlock({ level: 3, secret: null, obtained: null }, ctx as never)).toEqual({
      type: "text",
      text: "recipeFinder.chefLevel:3",
      href: "/recipes/by-chef-level#level-3",
    });
  });

  it("links a level with no group of its own to the other-levels anchor", () => {
    const link = (level: number | null | undefined) =>
      (dishUnlock({ level, secret: null, obtained: null } as never, ctx as never) as { href: string }).href;
    expect(link(0)).toBe("/recipes/by-chef-level#level-other");
    expect(link(2.5)).toBe("/recipes/by-chef-level#level-other");
    expect(link(-1)).toBe("/recipes/by-chef-level#level-other");
    expect(link(3)).toBe("/recipes/by-chef-level#level-3");
  });

  it("prefers where the recipe is obtained over the secret note", () => {
    const value = dishUnlock({ level: null, secret: "Secret recipe", obtained: "Neighbor gifts" }, ctx as never);
    expect(value).toMatchObject({ text: "Neighbor gifts", href: "/recipes/by-chef-level#level-other" });
  });

  it("shows nothing rather than Unknown when the data has no source", () => {
    expect(dishUnlock({ level: null, secret: null, obtained: null }, ctx as never)).toEqual({ type: "none" });
  });
});

describe("recipes directory", () => {
  const listing = buildDishListing({ recipes, entities, locale: "eng" });
  const all = [...entities, ...recipes];
  const ctx: BrowseContext = {
    locale: "eng",
    t: (key) => key,
    get: (ref) => all.find((entity) => entity.id === ref.id && entity.kind === ref.kind),
    all,
    dishes: listing,
  };
  const { config, items } = buildBrowseData(DIRECTORIES.recipes as DirectoryDef<Recipe>, recipes, ctx);
  const facet = config.facets.find((each) => each.key === "material")!;
  const withType = (type: string[]) => ({ ...defaultState(config), facets: { type } });
  const offered = (type: string[]) => {
    const { counts } = applyState(items, withType(type), config);
    return Object.entries(counts.material)
      .filter(([, count]) => count > 0)
      .map(([value]) => value)
      .sort();
  };

  it("lists Cooking before Crafting whichever type has more recipes", () => {
    const boards = [1, 2, 3, 4].map((n) => ({ ...BOARD, id: `recipe.90${n}`, slug: `board-${n}` }));
    const dishes = recipes.filter((recipe) => recipe.id !== BOARD.id);
    for (const pool of [[...boards, dishes[0]], [BOARD, ...dishes]]) {
      const built = buildBrowseData(DIRECTORIES.recipes as DirectoryDef<Recipe>, pool, ctx);
      const type = built.config.facets.find((each) => each.key === "type")!;
      for (const picked of [[], ["cooking"], ["crafting"]]) {
        const { counts } = applyState(built.items, { ...defaultState(built.config), facets: { type: picked } }, built.config);
        expect(offeredOptions(type.options, counts.type, picked).map((option) => option.value)).toEqual(["cooking", "crafting"]);
      }
    }
  });

  it("offers ingredients for dishes and materials for crafting in one facet", () => {
    expect(facet.options.map((option) => option.value)).toEqual(
      expect.arrayContaining(["tomato", "vegetable", "fruit", "flower", "apple", "egg"]),
    );
  });

  it("counts only ingredients while Cooking is chosen", () => {
    expect(offered(["cooking"])).toEqual(["apple", "egg", "flower", "fruit", "tomato", "vegetable"]);
  });

  it("counts only materials while Crafting is chosen", () => {
    expect(offered(["crafting"])).toEqual(["tomato"]);
  });

  it("counts both when no type is chosen", () => {
    const { counts } = applyState(items, defaultState(config), config);
    expect(counts.material.tomato).toBe(2);
    expect(counts.material.egg).toBe(1);
  });

  it("filters dishes by a category and by a named item", () => {
    const run = (value: string) =>
      applyState(items, { ...defaultState(config), facets: { material: [value] } }, config).items.map((item) => item.slug);
    expect(run("fruit")).toEqual(["apple-pie"]);
    expect(run("tomato").sort()).toEqual(["inspo-card-board", "tomato-soup"]);
  });

  it("shapes the ingredient cell and finds dishes by ingredient name", () => {
    const pie = items.find((item) => item.slug === "apple-pie")!;
    expect(pie.fields.materials).toMatchObject({ type: "needs" });
    const needs = pie.fields.materials.type === "needs" ? pie.fields.materials.needs : [];
    expect(needs.map((need) => [need.parts.map((part) => part.label), need.qty])).toEqual([
      [["Flower", "Fruit (Rare)"], 1],
      [["Apple"], 2],
    ]);
    expect(applyState(items, { ...defaultState(config), q: "flower" }, config).items.map((item) => item.slug)).toEqual(["apple-pie"]);
  });

  it("keeps crafting materials as links and sorts dishes by slot count", () => {
    const board = items.find((item) => item.slug === "inspo-card-board")!;
    expect(board.fields.materials).toMatchObject({ type: "links" });
    expect(board.sort.materials).toBe(4);
    expect(items.find((item) => item.slug === "apple-pie")!.sort.materials).toBe(3);
  });

  it("shows where a crafting recipe is obtained, or a dash when the data has none", () => {
    const crafted = (id: string, extra: Recipe["extra"]): Recipe => ({
      ...BOARD,
      id: `recipe.${id}`,
      slug: `crafted-${id}`,
      extra,
    });
    const quest = crafted("9001", [{ label: { eng: "Obtained from" }, value: { eng: "Quest reward" } }]);
    const bare = crafted("9002", undefined);
    const built = buildBrowseData(DIRECTORIES.recipes as DirectoryDef<Recipe>, [quest, bare], {
      ...ctx,
      all: [...all, quest, bare],
    });
    const unlock = (slug: string) => built.items.find((item) => item.slug === slug)!.fields.unlock;
    expect(unlock("crafted-9001")).toEqual({ type: "text", text: "Quest reward" });
    expect(unlock("crafted-9002")).toEqual({ type: "none" });
  });

  it("never says Unknown for a dish with no known source", () => {
    const bare = items.find((item) => item.slug === "mystery-plate")!;
    expect(bare.fields.unlock).toEqual({ type: "none" });
  });
});

describe("recipes Made with facet follows the type facet", () => {
  const woods = ["Oak", "Pine", "Birch", "Cedar", "Elm"].map((name, at) => crop(String(10 + at), `${name} Log`, []));
  const planks = woods.map((wood, at) => ({
    ...BOARD,
    id: `recipe.${3000 + at}`,
    slug: `plank-${at}`,
    catalogNo: 3000 + at,
    name: { eng: `Plank ${at}` },
    materials: [{ item: { kind: "crop" as const, id: wood.id }, qty: 2 }],
  })) as Recipe[];
  const foods = ["Plum", "Fig", "Leek", "Oat", "Bean"].map((name, at) => crop(String(20 + at), name, []));
  const meals = foods.map((food, at) => dish(String(2020000 + at), `Meal ${at}`, food.name.eng ?? ""));
  const recipes = [...planks, ...meals];
  const entities = [...woods, ...foods];
  const listing = buildDishListing({ recipes, entities, locale: "eng" });
  const all = [...entities, ...recipes];
  const ctx: BrowseContext = {
    locale: "eng",
    t: (key) => key,
    get: (ref) => all.find((entity) => entity.id === ref.id && entity.kind === ref.kind),
    all,
    dishes: listing,
  };
  const { config, items } = buildBrowseData(DIRECTORIES.recipes as DirectoryDef<Recipe>, recipes, ctx);
  const facet = config.facets.find((each) => each.key === "material")!;
  const shown = (type: string[], picked: string[] = []) => {
    const state = { ...defaultState(config), facets: type.length > 0 ? { type } : ({} as Record<string, string[]>) };
    const { counts } = applyState(items, state, config);
    return offeredOptions(facet.options, counts.material, picked).map((option) => option.value).sort();
  };
  const woodSlugs = woods.map((wood) => wood.slug).sort();
  const foodSlugs = foods.map((food) => food.slug).sort();

  it("offers only cooking ingredients with Cooking chosen", () => {
    expect(shown(["cooking"])).toEqual(foodSlugs);
  });

  it("offers only crafting materials with Crafting chosen", () => {
    expect(shown(["crafting"])).toEqual(woodSlugs);
  });

  it("offers everything with both types chosen or none chosen", () => {
    const everything = [...woodSlugs, ...foodSlugs].sort();
    expect(shown(["crafting", "cooking"])).toEqual(everything);
    expect(shown([])).toEqual(everything);
  });

  it("never offers an option that leaves the list empty", () => {
    for (const type of [[], ["cooking"], ["crafting"], ["crafting", "cooking"]]) {
      for (const value of shown(type)) {
        const facets: Record<string, string[]> = { material: [value] };
        if (type.length > 0) facets.type = type;
        const state = { ...defaultState(config), facets };
        expect(applyState(items, state, config).items.length).toBeGreaterThan(0);
      }
    }
  });

  it("keeps a picked option in view so the empty list can be undone", () => {
    expect(shown(["cooking"], [woodSlugs[0]])).toContain(woodSlugs[0]);
  });
});
