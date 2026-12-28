import { describe, expect, it } from "vitest";
import eng from "../messages/eng.json";
import {
  APPLE,
  BEET,
  ENTITIES,
  dish,
  CARP,
  COD,
  CRAB,
  EGG,
  critter,
  forage,
  MEAT,
  MILK,
  RARE_BEET,
  OATS,
  RARE_CARP,
  ROSE,
  SHRIMP,
  STONE,
  WOOD,
  STAR_CARP,
  URCHIN,
  WHEAT,
  buildFixtureFinder,
} from "./cook-list-fixtures";
import {
  isProduceMeatNeed,
  produceMeatKeys,
  relabelIngredientText,
  relabelSlots,
  slotContents,
  slotFamily,
  slotLabel,
  type SlotLabelTable,
} from "./produce-meat";
import { buildRecipeFinder, covers, findRecipes, matchRecipe } from "./recipe-finder";

const finder = buildFixtureFinder();
const byName = (name: string) => finder.recipes.find((each) => each.name === name)!;
const info = new Map(finder.ingredients.map((item) => [item.key, item]));
const ready = (name: string, held: string[]) =>
  matchRecipe(byName(name), Object.fromEntries(held.map((key) => [key, 1])), info).missing.length === 0;

describe("the Produce/Meat slot", () => {
  it("is recognized only on the dishes that use it", () => {
    const wide = finder.recipes.filter((recipe) => recipe.needs.some(isProduceMeatNeed)).map((recipe) => recipe.name);
    expect(wide).toEqual(["Homestyle Medley", "Rare Medley", "Dreamy Medley"]);
    expect(byName("Carapulcra").needs.some(isProduceMeatNeed)).toBe(false);
  });

  it("accepts every kind of produce, seafood and the rest of the meat half, and nothing you cannot cook", () => {
    const need = byName("Homestyle Medley").needs[0];
    const accepted = (key: string) => matchRecipe(
      { ...byName("Homestyle Medley"), needs: [{ ...need, qty: 1 }] },
      { [key]: 1 },
      info,
    ).missing.length === 0;
    for (const each of [BEET, MEAT, MILK, EGG, CARP, COD, URCHIN]) expect(accepted(each.id)).toBe(true);
    for (const each of [WHEAT, OATS, APPLE, ROSE, CRAB, SHRIMP]) expect(accepted(each.id)).toBe(true);
    for (const each of [WOOD, STONE]) expect(accepted(each.id)).toBe(false);
  });

  it("fills a rare slot only with rare items and a stellar slot only with stellar ones", () => {
    expect(ready("Rare Medley", [CARP.id, MEAT.id])).toBe(false);
    expect(ready("Rare Medley", [RARE_CARP.id, MEAT.id])).toBe(true);
    expect(ready("Rare Medley", [RARE_BEET.id, MEAT.id])).toBe(true);
    expect(ready("Dreamy Medley", [RARE_CARP.id, MEAT.id])).toBe(false);
    expect(ready("Dreamy Medley", [STAR_CARP.id, MEAT.id])).toBe(true);
  });

  it("changes what fits only for the dishes with an open slot", () => {
    const fitting = (name: string) =>
      ENTITIES.filter((each) => byName(name).needs.some((need) => covers(need, each.id, info))).map((each) => each.name.eng);
    const cookable = ENTITIES.filter((each) => each !== WOOD && each !== STONE && each.name.eng !== "Cheese").map((each) => each.name.eng);
    expect(fitting("Homestyle Medley")).toEqual(cookable);
    expect(fitting("Fish Pie")).toEqual(["Wheat", "Oats", "Carp", "Koi", "Rainbow Koi", "Trout"]);
    expect(fitting("Shell Platter")).toEqual(["Prawn", "Crab", "Urchin"]);
    expect(fitting("Flower Tart")).toEqual(["Milk", "Rose", "Apple"]);
    expect(fitting("Milk Toast")).toEqual(["Milk", "Tomato"]);
  });

  it("lets Carapulcra take a rare item of the meat half but not produce", () => {
    expect(ready("Carapulcra", [RARE_CARP.id, WHEAT.id])).toBe(true);
    expect(ready("Carapulcra", [CARP.id, WHEAT.id])).toBe(false);
    expect(ready("Carapulcra", [MEAT.id, WHEAT.id])).toBe(false);
    expect(ready("Carapulcra", [RARE_BEET.id, WHEAT.id])).toBe(false);
  });

  it("maps slot names to class keys with the grade", () => {
    expect(produceMeatKeys("Meat Dish")).toEqual(["class:meat", "class:egg", "class:milk", "class:fish", "class:seafood"]);
    expect(produceMeatKeys("Vegetable Meat Dish (Rare)")).toContain("class:vegetable#2");
    for (const each of ["fruit", "grain", "mushroom", "flower"]) {
      expect(produceMeatKeys("Vegetable Meat Dish")).toContain(`class:${each}`);
      expect(produceMeatKeys("Meat Dish")).not.toContain(`class:${each}`);
    }
    expect(produceMeatKeys("Meat Dish (Stellar)")).not.toContain("class:vegetable#3");
    expect(produceMeatKeys("Vegetable")).toEqual([]);
    expect(produceMeatKeys("Tomato")).toEqual([]);
  });
});

describe("open slots follow the station the dish is cooked at", () => {
  const MUSHROOM = forage("30", "Enoki Mushroom", ["Mushroom"]);
  const RARE_ROSE = forage("31", "Violet Rose", ["Flower"], 2);
  const CLAM = critter("32", "Clam", "Shellfish");
  const RARE_CLAM = critter("33", "Purple Clam", "Shellfish", 2);
  const every = [...ENTITIES, MUSHROOM, RARE_ROSE, CLAM, RARE_CLAM];
  const SLOTS = { Homestyle: "Vegetable / Meat Dish", Rare: "Vegetable Meat Dish (Rare)", Dreamy: "Vegetable Meat Dish (Stellar)" };
  const at = (cookware: string, name: string, slot: string) => ({
    ...dish(`${cookware}-${name}`, `${name} ${cookware}`, `${slot} + Vegetable / Meat Dish`),
    extra: [
      { label: { eng: "Ingredients" }, value: { eng: `${slot} + Vegetable / Meat Dish` } },
      { label: { eng: "Cooked in" }, value: { eng: cookware } },
    ],
  });
  const stations = buildRecipeFinder({
    recipes: ["Blender", "Cooking Pot", "Oven · from Chef Level 4"].flatMap((cookware) =>
      Object.entries(SLOTS).map(([name, slot]) => at(cookware, name, slot)),
    ),
    entities: every,
    cooking: null,
    locale: "eng",
  });
  const groups = new Map(stations.ingredients.map((item) => [item.key, item]));
  const offered = (...held: { id: string }[]) =>
    findRecipes(stations.recipes, {
      mode: "cooking",
      held: Object.fromEntries(held.map((each) => [each.id, 1])),
      chef: null,
      sort: "name",
      groups,
    }).ready.map((each) => each.recipe.name);

  it("leaves meat, fish, mushrooms, flowers and other seafood out of the Blender", () => {
    for (const each of [MEAT, CARP, COD, MUSHROOM, ROSE, SHRIMP, CRAB, URCHIN]) {
      expect(offered(each, BEET), each.name.eng).toEqual(["Homestyle Cooking Pot", "Homestyle Oven · from Chef Level 4"]);
      expect(offered(each, RARE_BEET).filter((name) => name.endsWith("Blender")), each.name.eng).toEqual([]);
    }
  });

  it("blends what the dish page names", () => {
    for (const each of [WHEAT, APPLE, CLAM, EGG, MILK]) {
      expect(offered(each, BEET), each.name.eng).toContain("Homestyle Blender");
      expect(offered(each, RARE_BEET), each.name.eng).toContain("Rare Blender");
    }
    expect(offered(RARE_CLAM, BEET)).not.toContain("Rare Blender");
  });

  it("takes crops, fish and shore creatures for a rare slot elsewhere, but no rare flower", () => {
    for (const each of [RARE_BEET, RARE_CARP, RARE_CLAM]) expect(offered(each, BEET), each.name.eng).toContain("Rare Cooking Pot");
    expect(offered(RARE_ROSE, BEET)).toEqual(["Homestyle Cooking Pot", "Homestyle Oven · from Chef Level 4"]);
  });
});

const TABLE: SlotLabelTable = {
  eng: {
    produceMeat: "Produce or Meat",
    produceMeatRare: "Produce or Meat (Rare)",
    produceMeatStellar: "Produce or Meat (Stellar)",
    meatRare: "Meat (Rare)",
    meatStellar: "Meat (Stellar)",
  },
  deu: {
    produceMeat: "Gemüse oder Fleisch",
    produceMeatRare: "Gemüse oder Fleisch (Selten)",
    produceMeatStellar: "Gemüse oder Fleisch (Stellar)",
    meatRare: "Fleisch (Selten)",
    meatStellar: "Fleisch (Stellar)",
  },
};

describe("one name for the slot", () => {
  it("recognizes the game's three spellings and nothing else", () => {
    expect(slotFamily("Vegetable / Meat Dish")).toEqual({ half: "both" });
    expect(slotFamily("Vegetable Meat Dish (Rare)")).toEqual({ half: "both", grade: "rare" });
    expect(slotFamily("Meat Dish (Stellar)")).toEqual({ half: "meat", grade: "stellar" });
    expect(slotFamily("Meat")).toBeNull();
    expect(slotFamily("Vegetables (Rare)")).toBeNull();
    expect(slotLabel(TABLE.eng, { half: "meat", grade: "rare" })).toBe("Meat (Rare)");
  });

  it("rewrites only the slot parts of the ingredient text, per language", () => {
    const out = relabelIngredientText(
      {
        eng: "Vegetable Meat Dish (Rare) + Vegetable / Meat Dish + Wheat",
        deu: "Vegetarisches Gericht Fleischgericht (Selten) + Vegetarisches Gericht / Fleischgericht + Weizen",
        fra: "x + y",
      },
      TABLE,
    );
    expect(out.eng).toBe("Produce or Meat (Rare) + Produce or Meat + Wheat");
    expect(out.deu).toBe("Gemüse oder Fleisch (Selten) + Gemüse oder Fleisch + Weizen");
    expect(out.fra).toBe("x + y");
    expect(relabelIngredientText({ eng: "Wheat + Milk" }, TABLE)).toEqual({ eng: "Wheat + Milk" });
    expect(relabelIngredientText({ eng: "Meat Dish (Rare) + Grains", deu: "a + b + c" }, TABLE).deu).toBe("a + b + c");
  });

  it("collapses a slot's options into the one name in every language", () => {
    const slot = {
      label: { eng: "Vegetable / Meat Dish", deu: "x / y" },
      options: [{ name: { eng: "Vegetable" } }, { name: { eng: "Meat Dish" } }],
    };
    const [out] = relabelSlots([slot], TABLE);
    expect(out.label).toEqual({ eng: "Produce or Meat", deu: "Gemüse oder Fleisch" });
    expect(out.options).toHaveLength(1);
    expect((out.options[0].name as Record<string, string>).deu).toBe("Gemüse oder Fleisch");
    const other = { label: { eng: "Wheat" }, options: [{ name: { eng: "Wheat" } }] };
    expect(relabelSlots([other], TABLE)[0]).toBe(other);
  });

  it("finds the slot and its classes after the rename", () => {
    const text = relabelIngredientText(
      { eng: "Vegetable Meat Dish (Rare) + Vegetable / Meat Dish + Meat Dish (Rare) + Meat" },
      TABLE,
    );
    const finder = buildRecipeFinder({
      recipes: [dish("900", "Renamed", text.eng ?? "")],
      entities: ENTITIES,
      cooking: null,
      locale: "eng",
    });
    const needs = finder.recipes[0].needs;
    expect(needs.map((need) => need.options)).toEqual([
      ["name:produce or meat (rare)"],
      ["name:produce or meat"],
      ["name:meat (rare)"],
      ["forage.3"],
    ]);
    expect(needs.filter(isProduceMeatNeed)).toHaveLength(2);
    expect(needs[0].accepts).toContain("class:fish#2");
    expect(needs[2].accepts).toEqual(["name:meat (rare)", "class:fish#2"]);
    expect(needs[3].accepts).toEqual(["forage.3", "class:meat"]);
    expect(finder.ingredients.find((each) => each.key === "name:meat (rare)")?.name).toBe("Meat (Rare)");
  });
});

describe("what the page says a slot takes", () => {
  it("reads the game's own names and the names the site shows", () => {
    expect(slotContents("Vegetable / Meat Dish")).toEqual({ half: "both" });
    expect(slotContents("Produce or Meat")).toEqual({ half: "both" });
    expect(slotContents("Produce or Meat (Rare)")).toEqual({ half: "both", grade: "rare" });
    expect(slotContents("Produce or Meat (Stellar)")).toEqual({ half: "both", grade: "stellar" });
    expect(slotContents("Meat (Rare)")).toEqual({ half: "meat", grade: "rare" });
  });

  it("knows what every relabeled slot takes", () => {
    for (const raw of ["Vegetable / Meat Dish", "Vegetable Meat Dish (Rare)", "Vegetable Meat Dish (Stellar)", "Meat Dish (Rare)"]) {
      expect(slotContents(raw)).not.toBeNull();
      expect(slotContents(slotLabel(eng.produceMeat, slotFamily(raw)!))).toEqual(slotContents(raw));
    }
  });

  it("leaves other slots alone", () => {
    for (const name of ["Vegetables", "Meat", "Grains", "Fish (Rare)", ""]) expect(slotContents(name)).toBeNull();
  });
});
