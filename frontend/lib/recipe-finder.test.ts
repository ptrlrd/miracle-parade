import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  EMPTY_FINDER,
  MAX_HELD_QTY,
  buildRecipeFinder,
  chefLevels,
  dishFacts,
  findRecipes,
  matchRecipe,
  parseFinderState,
  setHeldQty,
  toggleHeld,
  type FinderQuery,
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
      ],
    },
  ],
};

const build = (locale: "eng" | "fra" = "eng") =>
  buildRecipeFinder({
    recipes: [CHAIR_CARD, TABLE_CARD, BROKEN_CARD, BREAD, PIE, SALAD, STEW, MESS],
    entities: [WOOD, STONE, WHEAT, CHAIR, TABLE],
    cooking: COOKING,
    locale,
  });

const DATA = build();
const byName = (name: string) => DATA.recipes.find((each) => each.name === name)!;
const query = (patch: Partial<FinderQuery>): FinderQuery => ({
  mode: "cooking",
  held: {},
  counting: false,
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
      href: "/recipes/inspo-card-harvest-chair",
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
  it("only asks whether an ingredient is held by default", () => {
    expect(matchRecipe(byName("Plain Bread"), { [WHEAT.id]: 1 }, false).missing).toEqual([]);
    const pie = matchRecipe(byName("Garden Pie"), { [WHEAT.id]: 1 }, false);
    expect(pie.met).toBe(1);
    expect(pie.missing).toEqual([{ need: byName("Garden Pie").needs[1], short: 1 }]);
    expect(matchRecipe(byName("Garden Pie"), { [WHEAT.id]: 1, "name:flower": 1 }, false).missing).toEqual([]);
  });

  it("counts quantities when asked to", () => {
    expect(matchRecipe(byName("Plain Bread"), { [WHEAT.id]: 1 }, true).missing).toEqual([
      { need: byName("Plain Bread").needs[0], short: 1 },
    ]);
    expect(matchRecipe(byName("Plain Bread"), { [WHEAT.id]: 2 }, true).missing).toEqual([]);
    expect(matchRecipe(byName("Harvest Chair"), { [WOOD.id]: 3, [STONE.id]: 2 }, true).missing).toEqual([
      { need: byName("Harvest Chair").needs[0], short: 2 },
    ]);
  });

  it("does not spend one item on two slots", () => {
    const salad = byName("Petal Salad");
    expect(matchRecipe(salad, { "name:flower": 1 }, true).missing).toHaveLength(1);
    expect(matchRecipe(salad, { "name:flower": 2 }, true).missing).toEqual([]);
    expect(matchRecipe(salad, { "name:flower": 1, "name:fruit": 1 }, true).missing).toEqual([]);
  });
});

describe("finding recipes", () => {
  it("splits what can be made now from what is one ingredient short", () => {
    const found = findRecipes(DATA.recipes, query({ held: { [WHEAT.id]: 1 } }));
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
      query({ mode: "crafting", held: { [WOOD.id]: 1, [WHEAT.id]: 1 } }),
    );
    expect(names(found.ready)).toEqual(["Harvest Table"]);
    expect(names(found.almost)).toEqual(["Harvest Chair"]);
  });

  it("filters by chef level but keeps dishes with no level on record", () => {
    const held = { [WHEAT.id]: 1, "name:flower": 1 };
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
    const held = { [WHEAT.id]: 1, "name:flower": 1 };
    const sorted = (sort: FinderQuery["sort"]) => names(findRecipes(DATA.recipes, query({ held, sort })).ready);
    expect(sorted("price")).toEqual(["Petal Salad", "Garden Pie", "Plain Bread"]);
    expect(sorted("strength")).toEqual(["Garden Pie", "Petal Salad", "Plain Bread"]);
    expect(sorted("name")).toEqual(["Garden Pie", "Petal Salad", "Plain Bread"]);
  });
});

describe("what the visitor holds", () => {
  it("adds and removes an ingredient", () => {
    expect(toggleHeld({}, "a")).toEqual({ a: 1 });
    expect(toggleHeld({ a: 3, b: 1 }, "a")).toEqual({ b: 1 });
  });

  it("sets a quantity only for held ingredients", () => {
    expect(setHeldQty({ a: 1 }, "a", 7)).toEqual({ a: 7 });
    expect(setHeldQty({ a: 1 }, "a", 0)).toEqual({ a: 1 });
    expect(setHeldQty({ a: 1 }, "a", 5000)).toEqual({ a: MAX_HELD_QTY });
    expect(setHeldQty({ a: 1 }, "b", 2)).toEqual({ a: 1 });
  });

  it("reads saved state and ignores anything broken", () => {
    expect(
      parseFinderState('{"held":{"a":2,"b":0,"c":"x"},"counting":true,"mode":"crafting","chef":5,"sort":"price"}'),
    ).toEqual({ held: { a: 2 }, counting: true, mode: "crafting", chef: 5, sort: "price" });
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
  const ready = (held: Record<string, number>, counting = false) =>
    names(findRecipes(data.recipes, query({ held, counting, groups })).ready).sort();
  const almost = (held: Record<string, number>, counting = false) =>
    names(findRecipes(data.recipes, query({ held, counting, groups })).almost).sort();

  it("offers every item of a used category to pick", () => {
    expect(data.ingredients.map((each) => each.key)).toEqual(
      expect.arrayContaining([APPLE.id, PEAR.id, RARE_ROSE.id, CARP.id, GRAIN.id]),
    );
  });

  it("lets a held item fill a category slot it belongs to", () => {
    expect(ready({ [APPLE.id]: 1 })).toEqual(["Fruit Duo", "Fruit Juice"]);
    expect(ready({ [PEAR.id]: 1 })).toEqual(["Fruit Duo", "Fruit Juice"]);
    expect(ready({ [CARP.id]: 1, [GRAIN.id]: 1 })).toEqual(["Grilled Fish"]);
  });

  it("lets a held item fill a slot that names it, and its category too", () => {
    expect(ready({ [APPLE.id]: 1, [GRAIN.id]: 1 })).toEqual(["Apple Tart", "Fruit Duo", "Fruit Juice"]);
    expect(ready({ [PEAR.id]: 1, [GRAIN.id]: 1 })).toEqual(["Fruit Duo", "Fruit Juice"]);
  });

  it("does not let an item outside the category fill it", () => {
    expect(ready({ [ROSE.id]: 1 })).toEqual([]);
  });

  it("needs two fruit items for two fruit slots when counting, and never spends one twice", () => {
    expect(ready({ [APPLE.id]: 1 }, true)).toEqual(["Fruit Juice"]);
    const duo = matchRecipe(data.recipes.find((each) => each.name === "Fruit Duo")!, { [APPLE.id]: 1 }, true, groups);
    expect(duo.missing.map((each) => each.short)).toEqual([1]);
    expect(ready({ [APPLE.id]: 1, [PEAR.id]: 1 }, true)).toEqual(["Fruit Duo", "Fruit Juice"]);
    expect(ready({ [APPLE.id]: 2 }, true)).toEqual(["Fruit Duo", "Fruit Juice"]);
  });

  it("reassigns items so a named slot and a category slot can share what is held", () => {
    const tart = dish("305", "Apple Fruit Tart", "Apple + Fruit");
    const both = buildRecipeFinder({ recipes: [tart], entities: [APPLE, PEAR], cooking: null, locale: "eng" });
    const held = { [APPLE.id]: 1, [PEAR.id]: 1 };
    expect(findRecipes(both.recipes, query({ held, counting: true })).ready).toHaveLength(0);
    const lookup = new Map(both.ingredients.map((each) => [each.key, each]));
    expect(findRecipes(both.recipes, query({ held, counting: true, groups: lookup })).ready).toHaveLength(1);
    expect(findRecipes(both.recipes, query({ held: { [APPLE.id]: 1 }, counting: true, groups: lookup })).ready).toHaveLength(0);
  });

  it("counts a rare slot only for an item known to be rare", () => {
    expect(ready({ [ROSE.id]: 1 })).toEqual([]);
    expect(ready({ [RARE_ROSE.id]: 1 })).toEqual(["Rare Bouquet"]);
  });

  it("uses the same logic for the one-short list", () => {
    expect(almost({ [GRAIN.id]: 1 })).toEqual(["Apple Tart", "Grilled Fish"]);
  });
});
