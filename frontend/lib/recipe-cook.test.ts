import { describe, expect, it } from "vitest";
import { applyState, defaultState, toggleFacet } from "@/app/components/browse/state";
import type { BrowseConfig, BrowseItem } from "@/app/components/browse/types";
import { hasHeld, narrowByHeld } from "./recipe-cook";
import type { FinderIngredient, FinderRecipe } from "./recipe-finder";

const ingredients: FinderIngredient[] = [
  { key: "crop.flour", name: "Flour", modes: ["cooking"] },
  { key: "crop.egg", name: "Egg", modes: ["cooking"] },
  { key: "crop.milk", name: "Milk", modes: ["cooking"] },
  { key: "crop.wood", name: "Wood", modes: ["crafting"] },
];

const recipe = (key: string, mode: "cooking" | "crafting", needs: string[]): FinderRecipe => ({
  key,
  name: key,
  mode,
  href: `/recipes/${key}`,
  kind: "recipe",
  needs: needs.map((id) => ({ options: [id], qty: 1 })),
});

const recipes = [
  recipe("bread", "cooking", ["crop.flour"]),
  recipe("cake", "cooking", ["crop.flour", "crop.egg"]),
  recipe("custard", "cooking", ["crop.egg", "crop.milk"]),
  recipe("pudding", "cooking", ["crop.egg", "crop.milk", "crop.flour"]),
  recipe("chair", "crafting", ["crop.wood"]),
];

const config: BrowseConfig = {
  segment: "recipes",
  noun: "recipes",
  searchPlaceholder: "",
  primary: ["type"],
  facets: [
    {
      key: "type",
      label: "Type",
      options: [
        { value: "cooking", label: "Cooking" },
        { value: "crafting", label: "Crafting" },
      ],
    },
  ],
  sorts: [{ key: "name", label: "Name", field: "name", dir: "asc" }],
  labels: {},
  layout: "plates",
  plate: [],
  preview: { tags: [], facts: [] },
  columns: [],
};

const card = (key: string, type: string, index: number): BrowseItem => ({
  id: `recipe.${key}`,
  kind: "recipe",
  slug: key,
  href: `/recipes/${key}`,
  name: key,
  description: "",
  art: { id: `recipe.${key}`, kind: "recipe" },
  catalogNo: index,
  search: key,
  facets: { type: [type] },
  sort: { name: key },
  fields: {},
});

const listed = recipes.map((each, at) => card(each.key, each.mode, at));
const ids = (list: { id: string }[]) => list.map((each) => each.id.slice("recipe.".length));
const cook = (held: Record<string, number>, items = listed, counting = false) =>
  narrowByHeld(items, recipes, ingredients, { mode: "cooking", held, counting });

describe("narrowing the dish list by what is held", () => {
  it("lists dishes ready now before dishes one ingredient short", () => {
    const narrowed = cook({ "crop.flour": 1, "crop.egg": 1 });
    expect(ids(narrowed.items)).toEqual(["bread", "cake", "custard", "pudding"]);
    expect(narrowed.ready).toBe(2);
    expect(narrowed.almost).toBe(2);
  });

  it("marks what each one-short dish is missing and nothing for a ready dish", () => {
    const narrowed = cook({ "crop.flour": 1, "crop.egg": 1 });
    expect(narrowed.missing.has("recipe.cake")).toBe(false);
    expect(narrowed.missing.get("recipe.custard")?.map((each) => each.need.options)).toEqual([["crop.milk"]]);
    expect(narrowed.missing.get("recipe.pudding")?.map((each) => each.need.options)).toEqual([["crop.milk"]]);
  });

  it("drops dishes two or more ingredients short and dishes sharing nothing", () => {
    const narrowed = cook({ "crop.milk": 1 });
    expect(ids(narrowed.items)).toEqual(["custard"]);
    expect(narrowed.ready).toBe(0);
    expect(narrowed.almost).toBe(1);
  });

  it("keeps the order the list already had inside each group", () => {
    const reversed = [...listed].reverse();
    const narrowed = cook({ "crop.flour": 1, "crop.egg": 1 }, reversed);
    expect(ids(narrowed.items)).toEqual(["cake", "bread", "pudding", "custard"]);
  });

  it("combines with a filter already on the page", () => {
    const type = toggleFacet(defaultState(config), "type", "crafting");
    const filtered = applyState(listed, type, config).items;
    expect(ids(narrowByHeld(filtered, recipes, ingredients, { mode: "crafting", held: { "crop.wood": 1 }, counting: false }).items)).toEqual(["chair"]);
    expect(ids(cook({ "crop.flour": 1 }, filtered).items)).toEqual([]);
    const cooking = toggleFacet(defaultState(config), "type", "cooking");
    const narrowed = cook({ "crop.flour": 1, "crop.egg": 1 }, applyState(listed, cooking, config).items);
    expect(ids(narrowed.items)).toEqual(["bread", "cake", "custard", "pudding"]);
    const searched = applyState(listed, { ...cooking, q: "cu" }, config).items;
    expect(ids(cook({ "crop.flour": 1, "crop.egg": 1 }, searched).items)).toEqual(["custard"]);
  });

  it("needs enough of each ingredient when quantities count", () => {
    const twin: FinderRecipe = { ...recipe("twin", "cooking", []), needs: [{ options: ["crop.flour"], qty: 1 }, { options: ["crop.egg"], qty: 2 }] };
    const one = narrowByHeld([card("twin", "cooking", 9)], [twin], ingredients, {
      mode: "cooking",
      held: { "crop.flour": 1, "crop.egg": 1 },
      counting: true,
    });
    expect(one.ready).toBe(0);
    expect(one.almost).toBe(1);
    expect(one.missing.get("recipe.twin")?.[0].short).toBe(1);
  });
});

describe("quantities in the dish list", () => {
  const twin: FinderRecipe = {
    ...recipe("twin", "cooking", []),
    needs: [{ options: ["crop.egg"], qty: 2 }, { options: ["crop.flour"], qty: 1 }],
  };
  const run = (held: Record<string, number>) =>
    narrowByHeld([card("twin", "cooking", 9)], [twin], ingredients, { mode: "cooking", held, counting: true });

  it("is ready only with enough of the ingredient", () => {
    expect(run({ "crop.egg": 2, "crop.flour": 1 }).ready).toBe(1);
    expect(run({ "crop.egg": 1, "crop.flour": 1 }).ready).toBe(0);
  });

  it("marks the one missing unit and drops the dish when two are missing", () => {
    const one = run({ "crop.egg": 1, "crop.flour": 1 });
    expect(one.almost).toBe(1);
    expect(one.missing.get("recipe.twin")).toHaveLength(1);
    expect(run({ "crop.flour": 1 }).items).toEqual([]);
  });
});

describe("telling whether anything is picked", () => {
  it("is false with nothing held, so the page behaves as before", () => {
    expect(hasHeld(ingredients, {}, "cooking")).toBe(false);
    expect(hasHeld(ingredients, { "crop.flour": 0 }, "cooking")).toBe(false);
  });

  it("only counts what belongs to the chosen kind of recipe", () => {
    expect(hasHeld(ingredients, { "crop.wood": 1 }, "cooking")).toBe(false);
    expect(hasHeld(ingredients, { "crop.wood": 1 }, "crafting")).toBe(true);
    expect(hasHeld(ingredients, { "crop.flour": 1 }, "cooking")).toBe(true);
  });
});
