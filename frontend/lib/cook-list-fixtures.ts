import type { Crop, Critter, Forage, Recipe } from "@/types/game-data";
import { buildRecipeFinder, type RecipeFinderIndex } from "./recipe-finder";

const base = { description: {}, visibility: "public" as const };
let counter = 100;

function cls(name: string) {
  return { key: name.toLowerCase(), name: { eng: name } };
}

export function forage(id: string, name: string, classes: string[] = [], grade?: 2 | 3): Forage {
  return {
    ...base,
    id: `forage.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "forage",
    catalogNo: Number(id),
    name: { eng: name },
    locations: [],
    sellPrice: { value: null },
    countsAs: classes.map(cls),
    ...(grade ? { cookingGrade: grade } : {}),
  };
}

export function crop(id: string, name: string, classes: string[] = [], grade?: 2 | 3): Crop {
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
    countsAs: classes.map(cls),
    ...(grade ? { cookingGrade: grade } : {}),
  };
}

export function critter(id: string, name: string, creatureClass: string, rarity = 1): Critter {
  return {
    ...base,
    id: `critter.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "critter",
    catalogNo: Number(id),
    name: { eng: name },
    category: creatureClass.includes("Fish") ? "fish" : "critter",
    rarity: { value: rarity },
    sellPrice: { value: null },
    spawn: [],
    creatureClass: { eng: creatureClass },
    classKey: creatureClass.toLowerCase(),
  } as Critter;
}

export function dish(id: string, name: string, eng: string): Recipe {
  counter += 1;
  return {
    ...base,
    id: `recipe.${id}`,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    kind: "recipe",
    catalogNo: counter,
    name: { eng: name },
    outputQty: 1,
    materials: [],
    unlock: { value: null },
    extra: [{ label: { eng: "Ingredients" }, value: { eng } }],
  };
}

export function unknownDish(id: string, name: string): Recipe {
  return { ...dish(id, name, ""), extra: [{ label: { eng: "Quality" }, value: { eng: "Stellar" } }] };
}

export function craft(id: string, name: string, materials: { entity: Forage; qty: number }[]): Recipe {
  return {
    ...dish(id, name, ""),
    extra: [],
    materials: materials.map(({ entity, qty }) => ({ item: { kind: entity.kind, id: entity.id }, qty })),
  };
}

export const MILK = forage("1", "Milk", ["Milk", "Dairy"]);
export const CHEESE = forage("21", "Cheese", ["Dairy"]);
export const EGG = forage("2", "Egg", ["Egg"]);
export const MEAT = forage("3", "Meat", ["Meat"]);
export const WHEAT = forage("4", "Wheat", ["Grains"]);
export const OATS = forage("5", "Oats", ["Grains"]);
export const TOMATO = crop("6", "Tomato", ["Vegetables"]);
export const BEET = crop("7", "Beet", ["Vegetables"]);
export const RARE_BEET = crop("8", "Gold Beet", ["Vegetables"], 2);
export const CARP = critter("9", "Carp", "Freshwater Fish");
export const RARE_CARP = critter("10", "Koi", "Freshwater Fish", 2);
export const STAR_CARP = critter("20", "Rainbow Koi", "Freshwater Fish", 3);
export const TROUT = critter("11", "Trout", "Freshwater Fish");
export const COD = critter("12", "Cod", "Saltwater Fish");
export const SHRIMP = critter("13", "Prawn", "Shrimp");
export const CRAB = critter("14", "Crab", "Crab");
export const URCHIN = critter("15", "Urchin", "Sea Urchin");
export const ROSE = forage("16", "Rose", ["Flower"]);
export const APPLE = crop("17", "Apple", ["Fruit"]);
export const WOOD = forage("18", "Broken Wood");
export const STONE = forage("19", "Stone");

export const ENTITIES = [
  MILK,
  CHEESE,
  EGG,
  MEAT,
  WHEAT,
  OATS,
  TOMATO,
  BEET,
  RARE_BEET,
  CARP,
  RARE_CARP,
  STAR_CARP,
  TROUT,
  COD,
  SHRIMP,
  CRAB,
  URCHIN,
  ROSE,
  APPLE,
  WOOD,
  STONE,
];

export const RECIPES = [
  dish("200", "Pudding", "Milk + Egg + Egg"),
  dish("201", "Fish Pie", "Freshwater Fish + Grains"),
  dish("202", "Rare Fish Pie", "Freshwater Fish (Rare) + Grains"),
  dish("203", "Shell Platter", "Shrimp + Seafood + Seafood"),
  dish("204", "Flower Tart", "Flower / Fruit + Milk"),
  dish("205", "Homestyle Medley", "Vegetable / Meat Dish + Vegetable / Meat Dish"),
  dish("206", "Rare Medley", "Vegetable Meat Dish (Rare) + Vegetable / Meat Dish"),
  dish("207", "Dreamy Medley", "Vegetable Meat Dish (Stellar) + Vegetable / Meat Dish"),
  dish("208", "Carapulcra", "Meat Dish (Rare) + Grains"),
  dish("209", "Milk Toast", "Milk + Tomato"),
  dish("210", "Dairy Bowl", "Dairy + Egg"),
  unknownDish("300", "Feast Stew"),
  craft("400", "Harvest Chair", [
    { entity: WOOD, qty: 5 },
    { entity: STONE, qty: 2 },
  ]),
];

export function buildFixtureFinder(): RecipeFinderIndex {
  return buildRecipeFinder({ recipes: RECIPES, entities: ENTITIES, cooking: null, locale: "eng" });
}
