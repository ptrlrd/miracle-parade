import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { dishCooking } from "@/lib/dish-cooking";

const n = (eng: string) => ({ eng });
const table: DataTable = {
  title: n("Cooking"),
  sections: [
    { id: "dishes", title: n("d"), columns: [], rows: [{ dish: [{ name: n("Stir"), ref: "recipe.1" }], type: n("Stir-Fry") }] },
    {
      id: "dish-effects",
      title: n("e"),
      columns: [],
      rows: [{ dish: [{ name: n("Stir"), ref: "recipe.1" }], effect: n("Power Spread I"), chance: 25, gift: n("Joy I"), gift_chance: 50 }],
    },
    { id: "meal-effects", title: n("m"), columns: [], rows: [{ effect: n("Power Spread I"), what: n("Wide"), length: n("4 uses") }] },
    {
      id: "miracle-feasts",
      title: n("f"),
      columns: [],
      rows: [{ type: n("Stir-Fry"), feast: [{ name: n("Feast"), ref: "recipe.9" }] }],
    },
    {
      id: "miracle-feast-chance",
      title: n("c"),
      columns: [],
      rows: [
        { types: n("Stew, Stir-Fry"), level: 5, base: 20, c20: 36, c100: 72 },
        { types: n("Stew, Stir-Fry"), level: 4, base: 10, c20: 18, c100: 36 },
        { types: n("Soup"), level: 4, base: 10, c20: 15, c100: 30 },
      ],
    },
  ],
};

describe("dishCooking", () => {
  it("reads the effect with its chance, meaning and gift chance", () => {
    expect(dishCooking(table, "recipe.1", "eng").effect).toEqual({
      name: "Power Spread I",
      chance: 25,
      what: "Wide",
      length: "4 uses",
      gift: "Joy I",
      giftChance: 50,
    });
  });

  it("finds the Miracle Feast of the dish type and whether the dish is that feast", () => {
    const feast = dishCooking(table, "recipe.1", "eng").feast;
    expect(feast?.feast?.ref).toBe("recipe.9");
    expect(feast?.isFeast).toBe(false);
    expect(feast?.type).toBe("Stir-Fry");
  });

  it("gives nothing for an unknown dish or a missing table", () => {
    expect(dishCooking(table, "recipe.2", "eng")).toEqual({ effect: null, feast: null });
    expect(dishCooking(null, "recipe.1", "eng")).toEqual({ effect: null, feast: null });
  });
});
