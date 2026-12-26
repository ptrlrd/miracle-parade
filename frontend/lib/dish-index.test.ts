import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { dishesByType, dishIndex, sameEffect } from "@/lib/dish-index";

const item = (id: string) => [{ name: { eng: id }, ref: id }];
const section = (id: string, rows: DataTable["sections"][number]["rows"]) => ({ id, title: {}, columns: [], rows });
const table: DataTable = {
  title: {},
  sections: [
    section("dishes", [
      { dish: item("recipe.1"), type: { eng: "Stir-Fry" }, category: { eng: "Simple" }, chef: 3 },
      { dish: item("recipe.2"), type: { eng: "Main Dish" }, category: { eng: "Banquet" }, chef: 7 },
      { dish: item("recipe.3"), type: { eng: "Main Dish" }, category: { eng: "Simple" }, chef: 2 },
      { dish: item("recipe.4"), type: { eng: "Main Dish" }, category: { eng: "Secret" } },
    ]),
    section("dish-effects", [
      { dish: item("recipe.1"), effect: { eng: "Power Spread I" }, chance: 25 },
      { dish: item("recipe.2"), effect: { eng: "Power Spread III" }, chance: 100 },
      { dish: item("recipe.3"), effect: { eng: "Power Spread I" }, chance: 40 },
      { dish: item("recipe.4"), effect: { eng: "Lightfoot I" }, chance: 40 },
    ]),
    section("meal-effects", [{ effect: { eng: "Power Spread III" }, length: { eng: "10 uses" } }]),
  ],
};
const index = dishIndex(table, "eng");

describe("dishes an ingredient goes in", () => {
  it("puts the largest dish type first and the lowest Chef Level first in it", () => {
    const groups = dishesByType(index, ["recipe.1", "recipe.2", "recipe.3", "recipe.4", "recipe.unknown"]);
    expect(groups.map((group) => [group.name, group.dishes.map((dish) => dish.id)])).toEqual([
      ["Main Dish", ["recipe.3", "recipe.2", "recipe.4"]],
      ["Stir-Fry", ["recipe.1"]],
    ]);
  });

  it("knows a secret recipe has no Chef Level", () => {
    expect(index.get("recipe.4")).toMatchObject({ chef: null, secret: true });
  });
});

describe("other dishes with this effect", () => {
  it("matches any tier of the effect, strongest first", () => {
    expect(sameEffect(index, "recipe.1").map((dish) => dish.id)).toEqual(["recipe.2", "recipe.3"]);
  });

  it("carries how long the effect lasts", () => {
    expect(sameEffect(index, "recipe.1")[0].effect).toMatchObject({ tier: 3, chance: 100, length: "10 uses" });
  });

  it("is empty for an effect no other dish has", () => {
    expect(sameEffect(index, "recipe.4")).toEqual([]);
  });
});
