import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import type { DishFacts } from "@/lib/dish-index";
import { byChefThenName, feastDishes, feastPage } from "@/lib/feast-dishes";

const table: DataTable = {
  title: {},
  sections: [
    {
      id: "miracle-feasts",
      title: {},
      columns: [],
      rows: [{ type: { eng: "Grilled Dish", deu: "Grillgericht" }, feast: [{ ref: "recipe.21", name: { eng: "Mega Skewer" } }], price: 200, strength: 180 }],
    },
    {
      id: "miracle-feast-chance",
      title: {},
      columns: [],
      rows: [
        { level: 5, types: { eng: "Stew, Grilled Dish" } },
        { level: 4, types: { eng: "Stew, Grilled Dish" } },
        { level: 3, types: { eng: "Soup" } },
      ],
    },
  ],
};
const dish = (id: string, type: string, chef: number | null, secret = false): DishFacts => ({ id, type: { key: type, name: type }, chef, secret, effect: null });

describe("a Miracle Feast", () => {
  it("is known by its place in the feast list, not by its name", () => {
    expect(feastPage(table, "recipe.21")).toEqual({
      type: { eng: "Grilled Dish", deu: "Grillgericht" },
      typeKey: "Grilled Dish",
      chef: 4,
      strength: 180,
      price: 200,
    });
    expect(feastPage(table, "recipe.99")).toBeNull();
    expect(feastPage(null, "recipe.21")).toBeNull();
  });

  it("comes from the dishes of its type, lowest Chef Level first and secret ones last", () => {
    const index = new Map(
      [dish("s", "Grilled Dish", null, true), dish("b", "Grilled Dish", 6), dish("z", "Grilled Dish", 4), dish("a", "Grilled Dish", 4), dish("recipe.21", "Grilled Dish", null), dish("x", "Soup", 1)].map(
        (each) => [each.id, each],
      ),
    );
    const names = new Map([["s", "Secret"], ["b", "Bake"], ["z", "Zest"], ["a", "Apple"]]);
    expect(feastDishes(index, "Grilled Dish", "recipe.21").sort(byChefThenName(names, "en")).map(({ id }) => id)).toEqual(["a", "z", "b", "s"]);
  });
});
