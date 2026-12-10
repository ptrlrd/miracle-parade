import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import type { Critter, Entity, Recipe } from "@/types/game-data";
import {
  dishFactsOf,
  dishSlots,
  fitPools,
  relatedDishes,
  secretGiver,
  slotFits,
  topPriceBonus,
} from "./dish-page";

function dish(id: string, ingredients: string, more: Record<string, string> = {}, local?: string): Recipe {
  const rows = { Ingredients: ingredients, ...more };
  return {
    id,
    kind: "recipe",
    catalogNo: Number(id.split(".")[1]),
    name: { eng: id },
    materials: [],
    extra: Object.entries(rows).map(([label, value]) => ({
      label: { eng: label },
      value: label === "Ingredients" && local ? { eng: value, jpn: local } : { eng: value },
    })),
  } as unknown as Recipe;
}

function creature(id: number, name: string, klass: string, rarity: number, price: number): Critter {
  return {
    id: `critter.${id}`,
    kind: "critter",
    catalogNo: id,
    name: { eng: name },
    creatureClass: { eng: klass },
    classKey: klass.toLowerCase().replace(/ /g, "-"),
    rarity: { value: rarity },
    sellPrice: { value: price },
  } as unknown as Critter;
}

function plant(id: number, name: string, extra: Record<string, string>, price = 10): Entity {
  return {
    id: `forage.${id}`,
    kind: "forage",
    catalogNo: id,
    name: { eng: name },
    sellPrice: { value: price },
    extra: Object.entries(extra).map(([label, value]) => ({ label: { eng: label }, value: { eng: value } })),
  } as unknown as Entity;
}

const cell = (eng: string) => ({ eng });

describe("the slots of a dish", () => {
  it("reads options, quality and count from the ingredients line", () => {
    const slots = dishSlots(dish("recipe.1", "Fruit / Flower + Rice (Rare) + Wheat ×2"), "eng");
    expect(slots.map((slot) => [slot.options, slot.grade, slot.qty])).toEqual([
      [["Fruit", "Flower"], null, 1],
      [["Rice"], "rare", 1],
      [["Wheat"], null, 2],
    ]);
    expect(slots.map((slot) => slot.label)).toEqual(["Fruit / Flower", "Rice (Rare)", "Wheat ×2"]);
  });

  it("labels slots in the reader's language when the parts line up", () => {
    const temaki = dish("recipe.2", "Fruit / Flower + Rice (Rare)", {}, "フルーツ／花 + 米（レア）");
    const slots = dishSlots(temaki, "jpn");
    expect(slots.map((slot) => slot.label)).toEqual(["フルーツ／花", "米（レア）"]);
    expect(slots[0].names).toEqual(["フルーツ", "花"]);
    expect(slots[1].names).toEqual(["米"]);
    expect(dishSlots(dish("recipe.3", "Egg + Milk", {}, "卵"), "jpn").map((slot) => slot.label)).toEqual([
      "Egg",
      "Milk",
    ]);
  });
});

describe("what fits a slot", () => {
  const creatures = [
    creature(1, "Pearl Oyster", "Shellfish", 1, 25),
    creature(2, "Thorny Oyster", "Shellfish", 3, 220),
    creature(3, "Heart Cockle", "Shellfish", 2, 64),
    creature(4, "Blue Crab", "Crab", 1, 30),
  ];
  const pools = fitPools([
    plant(10, "Wheat", { Crop: "Wheat" }),
    plant(11, "Plump Wheat", { Crop: "Wheat" }, 25),
    plant(12, "Enoki Mushroom", { Type: "Mushroom" }, 8),
    plant(13, "Shiitake Mushroom", { Type: "Mushroom" }, 5),
  ]);

  it("lists the creatures of a class, cheapest first, with the class to link to", () => {
    const slots = dishSlots(dish("recipe.1", "Shellfish + Crab"), "eng");
    const [fit] = slotFits(slots[0], slots, creatures, pools);
    expect(fit.source).toBe("class");
    expect(fit.fits.map((entity) => entity.name.eng)).toEqual(["Pearl Oyster", "Heart Cockle", "Thorny Oyster"]);
    expect([fit.total, fit.classKey, fit.gradeUnknown]).toEqual([3, "shellfish", false]);
  });

  it("splits a class by rarity only when the dish asks for it twice", () => {
    const twice = dishSlots(dish("recipe.1", "Shellfish + Shellfish (Stellar)"), "eng");
    expect(slotFits(twice[1], twice, creatures, pools)[0].fits.map((e) => e.name.eng)).toEqual(["Thorny Oyster"]);
    const once = dishSlots(dish("recipe.1", "Shellfish (Stellar)"), "eng");
    expect(slotFits(once[0], once, creatures.slice(1, 2), pools)[0].total).toBe(1);
  });

  it("fits crops by the classes and quality they carry", () => {
    const crop = (id: number, name: string, keys: string[], grade?: 2 | 3) =>
      ({
        id: `crop.${id}`,
        kind: "crop",
        catalogNo: id,
        name: { eng: name },
        sellPrice: { value: id },
        countsAs: keys.map((key) => ({ key: key.toLowerCase().replace(/ /g, "-"), name: { eng: key } })),
        cookingGrade: grade,
      }) as unknown as Entity;
    const fitting = [
      crop(1, "Tomato", ["Tomato", "Red Vegetable"]),
      crop(2, "Plump Tomato", ["Tomato", "Red Vegetable"], 2),
      crop(3, "Dreamcrown Tomato", ["Tomato", "Red Vegetable"], 3),
      crop(4, "Avocado", ["Fruit"]),
    ];
    const slots = dishSlots(dish("recipe.1", "Red Vegetable + Tomato (Rare) + Tomato (Stellar) + Fruit"), "eng");
    const names = (at: number) => slotFits(slots[at], slots, fitting, pools)[0].fits.map((e) => e.name.eng);
    expect(names(0)).toEqual(["Tomato", "Plump Tomato", "Dreamcrown Tomato"]);
    expect(names(1)).toEqual(["Plump Tomato"]);
    expect(names(2)).toEqual(["Dreamcrown Tomato"]);
    const red = slotFits(slots[0], slots, fitting, pools)[0];
    expect([red.classKey, red.partial, red.gradeUnknown]).toEqual(["red-vegetable", false, false]);
    expect(slotFits(slots[3], slots, fitting, pools)[0]).toMatchObject({ partial: true, total: 1 });
  });

  it("names a single ingredient and says when the quality is not known", () => {
    const slots = dishSlots(dish("recipe.1", "Wheat + Wheat (Rare)"), "eng");
    const plain = slotFits(slots[0], slots, creatures, pools)[0];
    const graded = slotFits(slots[1], slots, creatures, pools)[0];
    expect([plain.source, plain.fits[0].name.eng, plain.gradeUnknown]).toEqual(["named", "Wheat", false]);
    expect(graded.gradeUnknown).toBe(true);
  });

  it("lists forage by its type and leaves unknown slots empty", () => {
    const slots = dishSlots(dish("recipe.1", "Mushroom + Vegetables"), "eng");
    const mushroom = slotFits(slots[0], slots, creatures, pools)[0];
    expect([mushroom.source, mushroom.fits.map((e) => e.name.eng)]).toEqual([
      "typed",
      ["Shiitake Mushroom", "Enoki Mushroom"],
    ]);
    expect(slotFits(slots[1], slots, creatures, pools)[0]).toMatchObject({ source: "unknown", fits: [] });
  });
});

describe("the facts of a dish", () => {
  const cooking = {
    title: cell("Cooking"),
    sections: [
      {
        id: "dishes",
        title: cell("All dishes"),
        columns: [],
        rows: [{ dish: [{ ref: "recipe.1", name: cell("Temaki") }], cookware: cell("Cooking Pot"), chef: 5, price: 30 }],
      },
      { id: "proficiency", title: cell("Proficiency"), columns: [], rows: [{ price: 0 }, { price: 10 }, { price: 20 }] },
    ],
  } as unknown as DataTable;

  it("come from the cooking table and the entry's own rows", () => {
    expect(dishFactsOf(dish("recipe.1", "Rice"), cooking)).toEqual({
      cookware: { eng: "Cooking Pot" },
      chef: 5,
      price: 30,
      secret: false,
    });
    const hidden = dishFactsOf(dish("recipe.9", "Rice", { Recipe: "Secret recipe", "Obtained from": "A festival" }), cooking);
    expect(hidden).toEqual({ secret: true, obtained: { eng: "A festival" } });
    expect(dishFactsOf(dish("recipe.1", "Rice"), null)).toEqual({ secret: false });
  });

  it("give the largest proficiency bonus, or none", () => {
    expect(topPriceBonus(cooking)).toBe(20);
    expect(topPriceBonus(null)).toBeNull();
  });

  it("find the neighbor who hands over a secret recipe", () => {
    const bonds = {
      title: cell("Bonds"),
      sections: [
        {
          id: "bff-gifts",
          title: cell("Gifts"),
          columns: [],
          rows: [{ neighbor: [{ ref: "neighbor.11", name: cell("Mochi") }], recipe: [{ ref: "recipe.9", name: cell("Bun") }] }],
        },
      ],
    } as unknown as DataTable;
    expect(secretGiver(bonds, "recipe.9")).toBe("neighbor.11");
    expect(secretGiver(bonds, "recipe.1")).toBeNull();
    expect(secretGiver(null, "recipe.9")).toBeNull();
  });
});

describe("related dishes", () => {
  it("are the ones sharing the most ingredients, never the dish itself", () => {
    const temaki = dish("recipe.1", "Saltwater Fish + Vegetables + Rice (Rare)");
    const all = [
      temaki,
      dish("recipe.2", "Rice + Egg"),
      dish("recipe.3", "Vegetables + Rice (Stellar)"),
      dish("recipe.4", "Milk + Wheat"),
    ];
    expect(relatedDishes(temaki, all, "eng").map((other) => other.id)).toEqual(["recipe.3", "recipe.2"]);
  });
});
