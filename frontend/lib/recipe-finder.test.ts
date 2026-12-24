import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  EMPTY_FINDER,
  MAX_HELD_QTY,
  buildRecipeFinder,
  addHeld,
  chefLevels,
  echoQuery,
  dishFacts,
  findRecipes,
  heldIsUsed,
  inMode,
  ingredientSection,
  sectionIngredients,
  matchRecipe,
  parseFinderState,
  setHeldQty,
  typedAmount,
  toggleHeld,
  type FinderQuery,
  type FinderRecipe,
  type RecipeNeed,
} from "./recipe-finder";
import type { Crop, Critter, Forage, Furniture, Recipe } from "@/types/game-data";

const base = { description: {}, visibility: "public" as const };

function forage(id: string, name: string, french?: string): Forage {
  return {
    ...base,
    id: `forage.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "forage",
    catalogNo: Number(id),
    name: french ? { eng: name, fra: french } : { eng: name },
    locations: [],
    sellPrice: { value: null },
  };
}

function furniture(id: string, name: string, price: number | null): Furniture {
  return {
    ...base,
    id: `furniture.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "furniture",
    catalogNo: Number(id),
    name: { eng: name },
    icon: `https://cdn.example/${id}.webp`,
    setTheme: { value: null },
    category: "basic",
    size: { value: null },
    sellPrice: { value: price },
  };
}

function recipe(id: string, name: string, patch: Partial<Recipe> = {}): Recipe {
  return {
    ...base,
    id: `recipe.${id}`,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    kind: "recipe",
    catalogNo: Number(id),
    name: { eng: name },
    outputQty: 1,
    materials: [],
    unlock: { value: null },
    ...patch,
  };
}

const dish = (id: string, name: string, eng: string, fra?: string) =>
  recipe(id, name, {
    extra: [{ label: { eng: "Ingredients" }, value: fra ? { eng, fra } : { eng } }],
  });

const WOOD = forage("1", "Broken Wood");
const STONE = forage("2", "Stone");
const WHEAT = forage("3", "Wheat", "Blé");
const CHAIR = furniture("10", "Harvest Chair", 12);
const TABLE = furniture("11", "Harvest Table", null);

const material = (entity: Forage, qty: number) => ({ item: { kind: entity.kind, id: entity.id }, qty });

const CHAIR_CARD = recipe("110", "Inspo Card: Harvest Chair", {
  output: { kind: "furniture", id: CHAIR.id },
  materials: [material(WOOD, 5), material(STONE, 2)],
});
const TABLE_CARD = recipe("111", "Inspo Card: Harvest Table", {
  output: { kind: "furniture", id: TABLE.id },
  materials: [material(WOOD, 8)],
});
const BROKEN_CARD = recipe("113", "Inspo Card: Lost Thing", {
  materials: [{ item: { kind: "forage", id: "forage.404" }, qty: 1 }],
});
const BREAD = dish("200", "Plain Bread", "Wheat + Wheat", "Blé + Blé");
const PIE = dish("201", "Garden Pie", "Wheat + Fruit / Flower", "Blé + Fruit (fr) / Fleur");
const SALAD = dish("202", "Petal Salad", "Fruit / Flower + Flower");
const STEW = dish("203", "Long Stew", "Wheat + Fish + Roots");
const MESS = recipe("204", "Burnt Mess");
const FEAST = recipe("205", "Feast Stew", {
  extra: [{ label: { eng: "Quality" }, value: { eng: "Stellar" } }],
});

const COOKING: DataTable = {
  title: { eng: "Cooking" },
  sections: [
    {
      id: "dishes",
      title: { eng: "All dishes" },
      columns: [],
      rows: [
        { dish: [{ ref: BREAD.id, name: BREAD.name }], chef: 1, strength: 30, priceLow: 10, priceHigh: 20 },
        { dish: [{ ref: PIE.id, name: PIE.name }], chef: 4, strength: 70, priceLow: 25 },
        { dish: [{ ref: SALAD.id, name: SALAD.name }], strength: 50, priceLow: 40, priceHigh: 60 },
        { dish: [{ ref: STEW.id, name: STEW.name }], strength: 60, price: 10 },
        { dish: [{ ref: FEAST.id, name: FEAST.name }], chef: 9 },
      ],
    },
  ],
};

const build = (locale: "eng" | "fra" = "eng") =>
  buildRecipeFinder({
    recipes: [CHAIR_CARD, TABLE_CARD, BROKEN_CARD, BREAD, PIE, SALAD, STEW, MESS, FEAST],
    entities: [WOOD, STONE, WHEAT, CHAIR, TABLE],
    cooking: COOKING,
    locale,
  });

const DATA = build();
const byName = (name: string) => DATA.recipes.find((each) => each.name === name)!;
const query = (patch: Partial<FinderQuery>): FinderQuery => ({
  mode: "cooking",
  held: {},

  chef: null,
  sort: "match",
  ...patch,
});
const names = (list: { recipe: { name: string } }[]) => list.map((each) => each.recipe.name);

describe("building the finder", () => {
  it("reads crafting recipes with their materials and the recipe page", () => {
    expect(byName("Harvest Chair")).toEqual({
      key: "110",
      name: "Harvest Chair",
      mode: "crafting",
      href: "/furniture/harvest-chair#craft",
      kind: "furniture",
      icon: "https://cdn.example/10.webp",
      needs: [
        { options: [WOOD.id], qty: 5 },
        { options: [STONE.id], qty: 2 },
      ],
      price: 12,
    });
    expect(byName("Harvest Table").price).toBeUndefined();
    expect(DATA.recipes.some((each) => each.key === "113")).toBe(false);
  });

  it("reads dishes with slots, alternatives and their facts", () => {
    expect(byName("Plain Bread")).toMatchObject({
      mode: "cooking",
      href: "/recipes/plain-bread",
      needs: [{ options: [WHEAT.id], qty: 2 }],
      chef: 1,
      strength: 30,
      priceRange: { low: 10, high: 20 },
    });
    expect(byName("Plain Bread").price).toBeUndefined();
    expect(byName("Garden Pie").priceRange).toEqual({ low: 25 });
    expect(byName("Long Stew")).not.toHaveProperty("priceRange");
    expect(byName("Long Stew")).not.toHaveProperty("price");
    expect(byName("Garden Pie").needs).toEqual([
      { options: [WHEAT.id], qty: 1 },
      { options: ["name:flower", "name:fruit"], qty: 1 },
    ]);
    expect(byName("Petal Salad").chef).toBeUndefined();
    expect(DATA.recipes.some((each) => each.name === "Burnt Mess")).toBe(false);
  });

  it("keeps dishes with facts but no ingredient list apart from the finder", () => {
    expect(DATA.unrecorded).toEqual([
      { key: "205", name: "Feast Stew", href: "/recipes/feast-stew", chef: 9 },
    ]);
    expect(DATA.recipes.some((each) => each.name === "Feast Stew")).toBe(false);
  });

  it("lists ingredients by how many recipes use them and where", () => {
    const wheat = DATA.ingredients.find((each) => each.key === WHEAT.id)!;
    expect(wheat).toMatchObject({ name: "Wheat", modes: ["cooking"], kind: "forage" });
    expect(DATA.ingredients.find((each) => each.key === WOOD.id)!.modes).toEqual(["crafting"]);
    expect(DATA.ingredients[0].key).toBe(WHEAT.id);
    expect(DATA.ingredients.map((each) => each.key)).toContain("name:fish");
  });

  it("shows ingredient names in the reader's language when they line up", () => {
    const french = build("fra").ingredients;
    expect(french.find((each) => each.key === WHEAT.id)!.name).toBe("Blé");
    expect(french.find((each) => each.key === "name:flower")!.name).toBe("Fleur");
  });

  it("reads dish facts and chef levels from the table", () => {
    expect(dishFacts(COOKING).get(SALAD.id)).toEqual({ strength: 50 });
    expect(dishFacts(null).size).toBe(0);
    expect(chefLevels(DATA.recipes)).toEqual([1, 4]);
  });
});

describe("matching", () => {
  it("reports which slots are filled and which are missing", () => {
    const pie = matchRecipe(byName("Garden Pie"), { [WHEAT.id]: 1 });
    expect(pie.met).toBe(1);
    expect(pie.missing).toEqual([{ need: byName("Garden Pie").needs[1], short: 1 }]);
    expect(matchRecipe(byName("Garden Pie"), { [WHEAT.id]: 1, "name:flower": 1 }).missing).toEqual([]);
  });

  it("counts quantities", () => {
    expect(matchRecipe(byName("Plain Bread"), { [WHEAT.id]: 1 }).missing).toEqual([
      { need: byName("Plain Bread").needs[0], short: 1 },
    ]);
    expect(matchRecipe(byName("Plain Bread"), { [WHEAT.id]: 2 }).missing).toEqual([]);
    expect(matchRecipe(byName("Harvest Chair"), { [WOOD.id]: 3, [STONE.id]: 2 }).missing).toEqual([
      { need: byName("Harvest Chair").needs[0], short: 2 },
    ]);
  });

  it("does not spend one item on two slots", () => {
    const salad = byName("Petal Salad");
    expect(matchRecipe(salad, { "name:flower": 1 }).missing).toHaveLength(1);
    expect(matchRecipe(salad, { "name:flower": 2 }).missing).toEqual([]);
    expect(matchRecipe(salad, { "name:flower": 1, "name:fruit": 1 }).missing).toEqual([]);
  });
});

describe("finding recipes", () => {
  it("splits what can be made now from what is one ingredient short", () => {
    const found = findRecipes(DATA.recipes, query({ held: { [WHEAT.id]: 2 } }));
    expect(names(found.ready)).toEqual(["Plain Bread"]);
    expect(names(found.almost)).toEqual(["Garden Pie"]);
  });

  it("shows nothing as nearly ready when nothing is held", () => {
    expect(findRecipes(DATA.recipes, query({}))).toEqual({ ready: [], almost: [] });
    expect(findRecipes(DATA.recipes, query({ mode: "crafting" })).almost).toEqual([]);
  });

  it("keeps to the chosen kind of recipe", () => {
    const found = findRecipes(
      DATA.recipes,
      query({ mode: "crafting", held: { [WOOD.id]: 8, [STONE.id]: 1, [WHEAT.id]: 1 } }),
    );
    expect(names(found.ready)).toEqual(["Harvest Table"]);
    expect(names(found.almost)).toEqual(["Harvest Chair"]);
  });

  it("filters by chef level but keeps dishes with no level on record", () => {
    const held = { [WHEAT.id]: 2, "name:flower": 2 };
    expect(names(findRecipes(DATA.recipes, query({ held })).ready)).toEqual([
      "Garden Pie",
      "Petal Salad",
      "Plain Bread",
    ]);
    expect(names(findRecipes(DATA.recipes, query({ held, chef: 2 })).ready)).toEqual([
      "Petal Salad",
      "Plain Bread",
    ]);
  });

  it("sorts by sell price, Strength or name", () => {
    const held = { [WHEAT.id]: 2, "name:flower": 2 };
    const sorted = (sort: FinderQuery["sort"]) => names(findRecipes(DATA.recipes, query({ held, sort })).ready);
    expect(sorted("price")).toEqual(["Petal Salad", "Garden Pie", "Plain Bread"]);
    expect(sorted("strength")).toEqual(["Garden Pie", "Petal Salad", "Plain Bread"]);
    expect(sorted("name")).toEqual(["Garden Pie", "Petal Salad", "Plain Bread"]);
  });
});

describe("finding recipes with quantities", () => {
  const recipe = (needs: { id: string; qty: number }[]): FinderRecipe => ({
    key: "r",
    name: "R",
    mode: "cooking",
    href: "/recipes/r",
    kind: "recipe",
    needs: needs.map((need) => ({ options: [need.id], qty: need.qty })),
  });
  const run = (needs: { id: string; qty: number }[], held: Record<string, number>) =>
    findRecipes([recipe(needs)], query({ held }));

  it("is ready only with at least the quantity every slot asks for", () => {
    expect(run([{ id: "a", qty: 2 }], { a: 1 }).ready).toHaveLength(0);
    expect(run([{ id: "a", qty: 2 }], { a: 2 }).ready).toHaveLength(1);
    expect(run([{ id: "a", qty: 2 }, { id: "b", qty: 1 }], { a: 5, b: 1 }).ready).toHaveLength(1);
  });

  it("is one short when exactly one unit is missing in total", () => {
    expect(run([{ id: "a", qty: 2 }], { a: 1 }).almost).toHaveLength(1);
    expect(run([{ id: "a", qty: 2 }, { id: "b", qty: 1 }], { a: 2 }).almost).toHaveLength(1);
    expect(run([{ id: "a", qty: 2 }, { id: "b", qty: 1 }], { a: 1, b: 1 }).almost).toHaveLength(1);
  });

  it("is not one short when two or more units are missing", () => {
    expect(run([{ id: "a", qty: 3 }], { a: 1 }).almost).toHaveLength(0);
    expect(run([{ id: "a", qty: 2 }, { id: "b", qty: 1 }], { a: 1 }).almost).toHaveLength(0);
  });

  it("does not offer a dish when nothing held goes toward it", () => {
    expect(run([{ id: "a", qty: 1 }], { z: 1 }).almost).toHaveLength(0);
    expect(run([{ id: "a", qty: 2 }], { z: 3 }).almost).toHaveLength(0);
  });

  it("always names exactly one missing unit for a one short dish", () => {
    const found = run([{ id: "a", qty: 3 }, { id: "b", qty: 1 }], { a: 2, b: 1 });
    expect(found.almost[0].missing.map((each) => each.short)).toEqual([1]);
  });
});

describe("what the visitor holds", () => {
  it("adds and removes an ingredient", () => {
    expect(toggleHeld({}, "a")).toEqual({ a: 1 });
    expect(toggleHeld({ a: 3, b: 1 }, "a")).toEqual({ b: 1 });
  });

  it("adds an ingredient at one and keeps an existing quantity", () => {
    expect(addHeld({}, "a")).toEqual({ a: 1 });
    expect(addHeld({ a: 4 }, "a")).toEqual({ a: 4 });
  });

  it("sets a quantity only for held ingredients", () => {
    expect(setHeldQty({ a: 1 }, "a", 7)).toEqual({ a: 7 });
    expect(setHeldQty({ a: 1 }, "a", 0)).toEqual({ a: 1 });
    expect(setHeldQty({ a: 1 }, "a", 5000)).toEqual({ a: MAX_HELD_QTY });
    expect(setHeldQty({ a: 1 }, "b", 2)).toEqual({ a: 1 });
  });

  it("reads an older selection without quantities as one of each", () => {
    expect(parseFinderState(JSON.stringify({ held: ["a", "b", 3, ""] })).held).toEqual({ a: 1, b: 1 });
    expect(parseFinderState(JSON.stringify({ held: { a: true, b: 500 } })).held).toEqual({ b: MAX_HELD_QTY });
    expect(parseFinderState(JSON.stringify({ held: "a" })).held).toEqual({});
  });

  it("reads saved state and ignores anything broken", () => {
    expect(
      parseFinderState('{"held":{"a":2,"b":0,"c":"x"},"counting":true,"mode":"crafting","chef":5,"sort":"price"}'),
    ).toEqual({ held: { a: 2 }, mode: "crafting", chef: 5, sort: "price" });
    expect(parseFinderState('{"mode":"baking","sort":"luck","chef":-1}')).toEqual(EMPTY_FINDER);
    expect(parseFinderState("nope")).toEqual(EMPTY_FINDER);
    expect(parseFinderState(null)).toEqual(EMPTY_FINDER);
  });
});

function crop(id: string, name: string, classes: string[], cookingGrade?: 2 | 3): Crop {
  return {
    ...base,
    id: `crop.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "crop",
    catalogNo: Number(id),
    name: { eng: name },
    seasons: [],
    growthDays: { value: null },
    regrows: { value: null },
    seedPrice: { value: null },
    sellPrice: { value: null },
    countsAs: classes.map((each) => ({ key: each.toLowerCase(), name: { eng: each } })),
    ...(cookingGrade ? { cookingGrade } : {}),
  };
}

function carp(): Critter {
  return {
    ...base,
    id: "critter.30",
    slug: "carp",
    kind: "critter",
    catalogNo: 30,
    name: { eng: "Carp" },
    category: "fish",
    rarity: { value: 1 },
    sellPrice: { value: null },
    spawn: [],
    creatureClass: { eng: "Freshwater Fish" },
  } as Critter;
}

describe("held items against categories", () => {
  const APPLE = crop("20", "Apple", ["Fruit", "Apple"]);
  const PEAR = crop("21", "Pear", ["Fruit"]);
  const RARE_PEAR = crop("22", "Shiny Pear", ["Fruit"], 2);
  const ROSE = crop("23", "Rose", ["Flower"]);
  const RARE_ROSE = crop("24", "Gold Rose", ["Flower"], 2);
  const GRAIN = crop("25", "Wheat", ["Wheat", "Grains"]);
  const CARP = carp();
  const JUICE = dish("300", "Fruit Juice", "Fruit");
  const DUO = dish("301", "Fruit Duo", "Fruit + Fruit");
  const APPLE_TART = dish("302", "Apple Tart", "Apple + Wheat");
  const BOUQUET = dish("303", "Rare Bouquet", "Flower (Rare)");
  const GRILL = dish("304", "Grilled Fish", "Fish + Grains");
  const data = buildRecipeFinder({
    recipes: [JUICE, DUO, APPLE_TART, BOUQUET, GRILL],
    entities: [APPLE, PEAR, RARE_PEAR, ROSE, RARE_ROSE, GRAIN, CARP],
    cooking: null,
    locale: "eng",
  });
  const groups = new Map(data.ingredients.map((each) => [each.key, each]));
  const ready = (held: Record<string, number>) =>
    names(findRecipes(data.recipes, query({ held, groups })).ready).sort();
  const almost = (held: Record<string, number>) =>
    names(findRecipes(data.recipes, query({ held, groups })).almost).sort();

  it("offers every item of a used category to pick", () => {
    expect(data.ingredients.map((each) => each.key)).toEqual(
      expect.arrayContaining([APPLE.id, PEAR.id, RARE_ROSE.id, CARP.id, GRAIN.id]),
    );
  });

  it("lets a held item fill a category slot it belongs to", () => {
    expect(ready({ [APPLE.id]: 2 })).toEqual(["Fruit Duo", "Fruit Juice"]);
    expect(ready({ [PEAR.id]: 2 })).toEqual(["Fruit Duo", "Fruit Juice"]);
    expect(ready({ [CARP.id]: 1, [GRAIN.id]: 1 })).toEqual(["Grilled Fish"]);
  });

  it("lets a held item fill a slot that names it, and its category too", () => {
    expect(ready({ [APPLE.id]: 2, [GRAIN.id]: 1 })).toEqual(["Apple Tart", "Fruit Duo", "Fruit Juice"]);
    expect(ready({ [PEAR.id]: 2, [GRAIN.id]: 1 })).toEqual(["Fruit Duo", "Fruit Juice"]);
  });

  it("does not let an item outside the category fill it", () => {
    expect(ready({ [ROSE.id]: 1 })).toEqual([]);
  });

  it("needs two fruit items for two fruit slots and never spends one twice", () => {
    expect(ready({ [APPLE.id]: 1 })).toEqual(["Fruit Juice"]);
    const duo = matchRecipe(data.recipes.find((each) => each.name === "Fruit Duo")!, { [APPLE.id]: 1 }, groups);
    expect(duo.missing.map((each) => each.short)).toEqual([1]);
    expect(ready({ [APPLE.id]: 1, [PEAR.id]: 1 })).toEqual(["Fruit Duo", "Fruit Juice"]);
    expect(ready({ [APPLE.id]: 2 })).toEqual(["Fruit Duo", "Fruit Juice"]);
  });

  it("reassigns items so a named slot and a category slot can share what is held", () => {
    const tart = dish("305", "Apple Fruit Tart", "Apple + Fruit");
    const both = buildRecipeFinder({ recipes: [tart], entities: [APPLE, PEAR], cooking: null, locale: "eng" });
    const held = { [APPLE.id]: 1, [PEAR.id]: 1 };
    expect(findRecipes(both.recipes, query({ held })).ready).toHaveLength(0);
    const lookup = new Map(both.ingredients.map((each) => [each.key, each]));
    expect(findRecipes(both.recipes, query({ held, groups: lookup })).ready).toHaveLength(1);
    expect(findRecipes(both.recipes, query({ held: { [APPLE.id]: 1 }, groups: lookup })).ready).toHaveLength(0);
  });

  it("counts a rare slot only for an item known to be rare", () => {
    expect(ready({ [ROSE.id]: 1 })).toEqual([]);
    expect(ready({ [RARE_ROSE.id]: 1 })).toEqual(["Rare Bouquet"]);
  });

  it("uses the same logic for the one-short list", () => {
    expect(almost({ [GRAIN.id]: 1 })).toEqual(["Apple Tart", "Grilled Fish"]);
  });
});

describe("grades and rarity", () => {
  const rose = (id: string, name: string, grade?: 2 | 3) => crop(id, name, ["Flower"], grade);
  const PLAIN = rose("40", "Rose");
  const RARE = rose("41", "Gold Rose", 2);
  const STELLAR = rose("42", "Star Rose", 3);
  const BOUQUET = dish("400", "Stellar Bouquet", "Flower (Stellar)");
  const data = buildRecipeFinder({
    recipes: [BOUQUET],
    entities: [PLAIN, RARE, STELLAR],
    cooking: null,
    locale: "eng",
  });
  const lookup = new Map(data.ingredients.map((each) => [each.key, each]));
  const ready = (held: Record<string, number>) =>
    findRecipes(data.recipes, query({ held, groups: lookup })).ready.length;

  it("fills a Stellar slot only with a grade 3 item", () => {
    expect(ready({ [STELLAR.id]: 1 })).toBe(1);
    expect(ready({ [RARE.id]: 1 })).toBe(0);
    expect(ready({ [PLAIN.id]: 1 })).toBe(0);
  });

  it("reads a creature's rarity as its grade", () => {
    const rare = { ...carp(), id: "critter.31", slug: "gold-carp", name: { eng: "Gold Carp" }, rarity: { value: 2 } } as Critter;
    const common = carp();
    const platter = dish("401", "Rare Platter", "Fish (Rare)");
    const fish = buildRecipeFinder({ recipes: [platter], entities: [rare, common], cooking: null, locale: "eng" });
    const names = new Map(fish.ingredients.map((each) => [each.key, each]));
    const run = (held: Record<string, number>) =>
      findRecipes(fish.recipes, query({ held, groups: names })).ready.length;
    expect(run({ [rare.id]: 1 })).toBe(1);
    expect(run({ [common.id]: 1 })).toBe(0);
  });

  it("recognizes a grade written with inner spaces the same way", () => {
    const spaced = buildRecipeFinder({
      recipes: [dish("402", "Spaced Bouquet", "Flower ( Stellar )")],
      entities: [PLAIN, STELLAR],
      cooking: null,
      locale: "eng",
    });
    const names = new Map(spaced.ingredients.map((each) => [each.key, each]));
    expect(findRecipes(spaced.recipes, query({ held: { [STELLAR.id]: 1 }, groups: names })).ready).toHaveLength(1);
    expect(findRecipes(spaced.recipes, query({ held: { [PLAIN.id]: 1 }, groups: names })).ready).toHaveLength(0);
  });
});

describe("ingredient text that names nothing", () => {
  it("skips a punctuation-only ingredient instead of making an empty pick", () => {
    const data = buildRecipeFinder({
      recipes: [dish("410", "Odd Plate", "??? + Wheat + ... / !!")],
      entities: [WHEAT],
      cooking: null,
      locale: "eng",
    });
    expect(data.recipes[0].needs.map((need) => need.options)).toEqual([[WHEAT.id]]);
    expect(data.ingredients.every((each) => /[a-z0-9]/i.test(each.key + each.name))).toBe(true);
    expect(data.ingredients.map((each) => each.name)).toEqual(["Wheat"]);
  });

  it("builds no recipe from text that is only punctuation", () => {
    const data = buildRecipeFinder({
      recipes: [dish("411", "Blank Plate", "??? + ---")],
      entities: [],
      cooking: null,
      locale: "eng",
    });
    expect(data.recipes).toEqual([]);
  });
});

describe("what the picker needs", () => {
  const APPLE = crop("50", "Apple", ["Fruit"]);
  const PEAR = crop("51", "Pear", ["Fruit"]);
  const data = buildRecipeFinder({
    recipes: [dish("500", "Fruit Bowl", "Fruit"), dish("501", "Apple Bowl", "Apple")],
    entities: [APPLE, PEAR],
    cooking: null,
    locale: "eng",
  });
  const pear = data.ingredients.find((each) => each.key === PEAR.id)!;

  it("sends an item reached only through a category without usage data", () => {
    expect(pear).not.toHaveProperty("uses");
    expect(pear.modes).toBeUndefined();
    expect(pear).toMatchObject({ name: "Pear", kind: "crop", groups: ["class:fruit"] });
    expect(inMode(pear, "cooking")).toBe(true);
    expect(inMode(pear, "crafting")).toBe(false);
  });

  it("keeps the modes of an item a recipe names", () => {
    const apple = data.ingredients.find((each) => each.key === APPLE.id)!;
    expect(apple.modes).toEqual(["cooking"]);
    expect(apple).not.toHaveProperty("uses");
  });

  it("orders the most used first", () => {
    expect(data.ingredients[0].key).toBe(APPLE.id);
  });
});

describe("matching cost", () => {
  it("answers a pathological recipe quickly", () => {
    const kinds = Array.from({ length: 400 }, (_, at) => `crop.${at}`);
    const held = Object.fromEntries(kinds.map((key) => [key, 1]));
    const recipe: FinderRecipe = {
      key: "huge",
      name: "Huge",
      mode: "cooking",
      href: "/recipes/huge",
      kind: "recipe",
      needs: Array.from({ length: 12 }, (_, slot) => ({
        options: [`name:slot-${slot}`],
        accepts: kinds.slice(slot * 20, slot * 20 + 80),
        qty: 80,
      })),
    };
    const started = performance.now();
    const match = matchRecipe(recipe, held);
    expect(performance.now() - started).toBeLessThan(100);
    expect(match.missing.length).toBeGreaterThan(0);
  });

  it("still finds the best fill for a normal recipe", () => {
    const recipe: FinderRecipe = {
      key: "pair",
      name: "Pair",
      mode: "cooking",
      href: "/recipes/pair",
      kind: "recipe",
      needs: [
        { options: ["a"], accepts: ["a", "b"], qty: 1 },
        { options: ["b"], accepts: ["b"], qty: 1 },
      ],
    };
    expect(matchRecipe(recipe, { a: 1, b: 1 }).missing).toEqual([]);
  });
});

describe("picker sections", () => {
  it("files single ingredients by category first and by the group they count as next", () => {
    expect(ingredientSection({ category: "fish", groups: ["class:fish"] })).toBe("fish");
    expect(ingredientSection({ category: "critter", groups: ["class:crab"] })).toBe("seafood");
    expect(ingredientSection({ category: "bug" })).toBe("bugs");
    expect(ingredientSection({ groups: ["class:rice", "class:grain"] })).toBe("grains");
    expect(ingredientSection({ groups: ["class:melon", "class:fruit"] })).toBe("fruitFlowers");
    expect(ingredientSection({ groups: ["class:flower"] })).toBe("fruitFlowers");
    expect(ingredientSection({ groups: ["class:potato", "class:vegetable"] })).toBe("vegetables");
    expect(ingredientSection({ groups: ["class:milk"] })).toBe("dairy");
    expect(ingredientSection({ groups: ["class:egg"] })).toBe("eggs");
    expect(ingredientSection({ groups: ["class:meat"] })).toBe("meat");
  });

  it("falls back to other for anything the data does not place", () => {
    expect(ingredientSection({})).toBe("other");
    expect(ingredientSection({ groups: ["class:mushroom"] })).toBe("other");
  });

  it("orders sections as listed, keeps item order inside each, and drops empty ones", () => {
    const items = [
      { key: "a", groups: ["class:vegetable"] },
      { key: "b", category: "fish" },
      { key: "c" },
      { key: "d", groups: ["class:vegetable"] },
    ];
    expect(sectionIngredients(items).map((each) => [each.section, each.items.map((i) => i.key)])).toEqual([
      ["fish", ["b"]],
      ["vegetables", ["a", "d"]],
      ["other", ["c"]],
    ]);
    expect(sectionIngredients([])).toEqual([]);
  });
});

describe("inherited category names", () => {
  it("never maps an inherited object member to a section", () => {
    for (const category of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      expect(ingredientSection({ category })).toBe("other");
    }
  });
});

describe("echoQuery", () => {
  it("trims and keeps short text", () => {
    expect(echoQuery("  rice ")).toBe("rice");
  });

  it("cuts on a code point boundary", () => {
    const long = "\u{1F41F}".repeat(50);
    const echoed = echoQuery(long);
    expect(echoed).toBe("\u{1F41F}".repeat(40) + "\u2026");
    expect(echoed.includes("\uFFFD")).toBe(false);
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(echoed)).toBe(false);
  });

  it("leaves text of exactly the limit alone", () => {
    expect(echoQuery("a".repeat(40))).toBe("a".repeat(40));
  });
});

describe("ingredients a dish accepts through a group", () => {
  const CARP = carp();
  const GRILL = dish("304", "Grilled Fish", "Fish + Wheat");
  const CARP_CARD = recipe("120", "Inspo Card: Carp Statue", {
    output: { kind: "furniture", id: CHAIR.id },
    materials: [material(CARP as unknown as Forage, 2), material(WOOD, 1)],
  });
  const build = (recipes: Recipe[]) =>
    buildRecipeFinder({ recipes, entities: [CARP, WOOD, WHEAT, CHAIR], cooking: null, locale: "eng" });

  it("offers a fish a crafting recipe also uses when picking cooking ingredients, in either recipe order", () => {
    for (const order of [[CARP_CARD, GRILL], [GRILL, CARP_CARD]]) {
      const found = build(order).ingredients.find((each) => each.key === CARP.id)!;
      expect(inMode(found, "cooking")).toBe(true);
      expect(inMode(found, "crafting")).toBe(true);
    }
  });

  it("never hides an ingredient a dish accepts by key or by group", () => {
    for (const order of [[CARP_CARD, GRILL], [GRILL, CARP_CARD]]) {
      const data = build(order);
      const accepted = new Set(
        data.recipes.filter((each) => each.mode === "cooking").flatMap((each) => each.needs.flatMap((need) => need.accepts ?? need.options)),
      );
      for (const item of data.ingredients) {
        const taken = accepted.has(item.key) || (item.groups ?? []).some((group) => accepted.has(group));
        if (taken) expect(inMode(item, "cooking"), item.name).toBe(true);
      }
    }
  });

  it("keeps a plain crafting material out of the cooking picker", () => {
    const found = build([CARP_CARD, GRILL]).ingredients.find((each) => each.key === WOOD.id)!;
    expect(inMode(found, "cooking")).toBe(false);
  });

  it("still lists an ingredient with no modes as a cooking ingredient", () => {
    expect(inMode({}, "cooking")).toBe(true);
    expect(inMode({}, "crafting")).toBe(false);
  });
});

describe("seafood", () => {
  const critter = (id: string, name: string, kind: string, rarity: 1 | 2 | 3 | 4 | 5 = 1): Critter => ({
    ...carp(),
    id: `critter.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    catalogNo: Number(id),
    name: { eng: name },
    creatureClass: { eng: kind },
    rarity: { value: rarity },
  });
  const CLAM = critter("40", "Clam", "Seafood");
  const SHRIMP = critter("41", "Pink Shrimp", "Shrimp");
  const RARE_CRAB = critter("42", "Gold Crab", "Crab", 2);
  const URCHIN = critter("43", "Purple Urchin", "Sea Urchin");
  const TUNA = critter("44", "Bluefin Tuna", "Saltwater Fish");
  const STEAM = dish("320", "Steamed Seafood", "Seafood + Seafood");
  const FEAST = dish("321", "Rare Seafood Plate", "Seafood (Rare)");
  const SOUP = dish("322", "Fish Soup", "Fish");
  const data = buildRecipeFinder({
    recipes: [STEAM, FEAST, SOUP],
    entities: [CLAM, SHRIMP, RARE_CRAB, URCHIN, TUNA],
    cooking: null,
    locale: "eng",
  });
  const groups = new Map(data.ingredients.map((each) => [each.key, each]));
  const ready = (held: Record<string, number>) =>
    names(findRecipes(data.recipes, query({ held, groups })).ready).sort();

  it("lets shrimp, lobster, crab, shellfish and urchin fill a seafood slot", () => {
    expect(ready({ [SHRIMP.id]: 2 })).toEqual(["Steamed Seafood"]);
    expect(ready({ [URCHIN.id]: 2 })).toEqual(["Steamed Seafood"]);
    expect(ready({ [CLAM.id]: 2 })).toEqual(["Steamed Seafood"]);
  });

  it("keeps the grade logic for a Rare seafood slot", () => {
    expect(ready({ [RARE_CRAB.id]: 2 })).toEqual(["Rare Seafood Plate", "Steamed Seafood"]);
    expect(ready({ [SHRIMP.id]: 1 })).not.toContain("Rare Seafood Plate");
  });

  it("counts two seafood items for two seafood slots", () => {
    expect(ready({ [SHRIMP.id]: 1 })).toEqual([]);
    expect(ready({ [SHRIMP.id]: 1, [URCHIN.id]: 1 })).toEqual(["Steamed Seafood"]);
  });

  it("does not count fish as seafood, and fish still count as fish", () => {
    expect(ready({ [TUNA.id]: 1 })).toEqual(["Fish Soup"]);
  });

  it("offers every seafood creature in the picker", () => {
    expect(data.ingredients.map((each) => each.key)).toEqual(
      expect.arrayContaining([CLAM.id, SHRIMP.id, RARE_CRAB.id, URCHIN.id]),
    );
  });
});


describe("a held group counts for the wider groups it belongs to", () => {
  const need = (name: string, grade?: string): RecipeNeed => {
    const label = grade ? `${name} (${grade})` : name;
    const level = grade === "rare" ? "#2" : grade === "stellar" ? "#3" : "";
    return { options: [`name:${label}`], qty: 1, accepts: [`name:${label}`, `class:${name}${level}`] };
  };
  const dishFor = (id: string, needs: RecipeNeed[]): FinderRecipe => ({
    key: id,
    name: id,
    mode: "cooking",
    href: `/recipes/${id}`,
    kind: "recipe",
    needs,
  });
  const steamed = dishFor("Steamed Seafood", [need("seafood")]);
  const poached = dishFor("Poached Fish", [need("fish")]);
  const rareSeafood = dishFor("Rare Seafood Feast", [need("seafood", "rare")]);
  const readyFor = (recipe: FinderRecipe, key: string) =>
    matchRecipe(recipe, { [key]: 1 }).missing.length === 0;

  it.each(["shrimp", "lobster", "crab", "shellfish", "sea urchin"])("%s counts for Seafood", (name) => {
    expect(readyFor(steamed, `name:${name}`)).toBe(true);
  });

  it.each(["freshwater fish", "saltwater fish"])("%s counts for Fish", (name) => {
    expect(readyFor(poached, `name:${name}`)).toBe(true);
  });

  it("keeps grades: Shrimp (Rare) fills Seafood (Rare) and Seafood, plain Shrimp does not fill Seafood (Rare)", () => {
    expect(readyFor(rareSeafood, "name:shrimp (rare)")).toBe(true);
    expect(readyFor(steamed, "name:shrimp (rare)")).toBe(true);
    expect(readyFor(rareSeafood, "name:shrimp")).toBe(false);
    expect(readyFor(rareSeafood, "class:shrimp#2")).toBe(true);
  });

  it("never works the other way round", () => {
    const shrimpDish = dishFor("Shrimp Cocktail", [need("shrimp")]);
    expect(readyFor(shrimpDish, "name:seafood")).toBe(false);
    expect(readyFor(shrimpDish, "name:fish")).toBe(false);
    expect(readyFor(poached, "name:shrimp")).toBe(false);
    expect(readyFor(steamed, "name:fish")).toBe(false);
  });

  it("lists the dish when a held group is the only thing picked", () => {
    const found = findRecipes([steamed, poached], query({ held: { "name:crab": 1 } }));
    expect(names(found.ready)).toEqual(["Steamed Seafood"]);
  });
});

describe("every ingredient offered in a mode is used by a recipe of that mode", () => {
  it("is used by at least one recipe, and a recipe needing more than held is not a match", () => {
    const data = build();
    const groups = new Map(data.ingredients.map((each) => [each.key, each]));
    for (const mode of ["cooking", "crafting"] as const) {
      for (const item of data.ingredients.filter((each) => inMode(each, mode))) {
        expect(heldIsUsed(data.recipes, { [item.key]: 1 }, mode, groups), `${mode}: ${item.name}`).toBe(true);
      }
    }
  });

  it("tells a recipe that needs more of a held item apart from one that does not use it", () => {
    const daisy: FinderRecipe = {
      key: "daisy",
      name: "Potted Daisy",
      mode: "crafting",
      href: "/daisy",
      kind: "recipe",
      needs: [{ options: ["forage.1"], qty: 5 }],
    };
    expect(heldIsUsed([daisy], { "forage.1": 1 }, "crafting")).toBe(true);
    expect(findRecipes([daisy], query({ mode: "crafting", held: { "forage.1": 1 } })).ready).toEqual([]);
    expect(findRecipes([daisy], query({ mode: "crafting", held: { "forage.1": 5 } })).ready).toHaveLength(1);
    expect(heldIsUsed([daisy], { "forage.2": 1 }, "crafting")).toBe(false);
    expect(heldIsUsed([daisy], { "forage.1": 1 }, "cooking")).toBe(false);
  });
});

describe("typing an amount", () => {
  it("clamps to the largest amount instead of dropping digits", () => {
    expect(typedAmount("100", 99)).toEqual({ text: "99", amount: 99 });
    expect(typedAmount("250", 99)).toEqual({ text: "99", amount: 99 });
    expect(typedAmount("1000", 999)).toEqual({ text: "999", amount: 999 });
    expect(typedAmount("99", 99)).toEqual({ text: "99", amount: 99 });
  });

  it("keeps an empty box and a lone zero open while typing", () => {
    expect(typedAmount("", 99)).toEqual({ text: "", amount: null });
    expect(typedAmount("0", 99)).toEqual({ text: "0", amount: null });
    expect(typedAmount("007", 99)).toEqual({ text: "7", amount: 7 });
    expect(typedAmount("1a2", 99)).toEqual({ text: "12", amount: 12 });
  });
});
