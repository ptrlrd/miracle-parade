import { describe, expect, it } from "vitest";
import type { Localized, OmnidexEntity } from "@/types/game-data";
import { FIXTURES } from "@/fixtures";
import {
  OMNIDEX_CATEGORIES,
  OMNIDEX_TABS,
  omnidexCategoryOf,
  omnidexNumber,
  omnidexOrder,
  omnidexTab,
  omnidexTabForType,
  isOmnidexMaterial,
  OMNIDEX_LEGACY_TYPES,
} from "./omnidex-tabs";
import { listedIn } from "./entity-links";

const typed = (value: string | null): { extra?: { label: Localized; value: Localized }[] } =>
  value === null ? {} : { extra: [{ label: { eng: "Type" }, value: { eng: value } }] };

const forage = (type: string | null) => ({ kind: "forage", catalogNo: 1, ...typed(type) }) as unknown as OmnidexEntity;
const critter = (category: string) => ({ kind: "critter", category, catalogNo: 1 }) as unknown as OmnidexEntity;

describe("Omnidex tab mapping", () => {
  it("keeps the game's category and tab order", () => {
    expect(OMNIDEX_CATEGORIES.map((category) => category.key)).toEqual(["fauna", "plants", "food"]);
    expect(OMNIDEX_TABS).toEqual(["aquatic", "land", "shore", "crops", "flowers", "wild", "forageables", "dishes"]);
  });

  it("maps creatures by their category", () => {
    expect(omnidexTab(critter("fish"))).toBe("aquatic");
    expect(omnidexTab(critter("bug"))).toBe("land");
    expect(omnidexTab(critter("critter"))).toBe("shore");
  });

  it("maps crops, dishes and forage types", () => {
    expect(omnidexTab({ kind: "crop" } as unknown as OmnidexEntity)).toBe("crops");
    expect(omnidexTab({ kind: "recipe" } as unknown as OmnidexEntity)).toBe("dishes");
    expect(omnidexTab(forage("Flower"))).toBe("flowers");
    expect(omnidexTab(forage("Tree"))).toBe("wild");
    expect(omnidexTab(forage("Shrub"))).toBe("wild");
    expect(omnidexTab(forage("Mushroom"))).toBe("forageables");
    expect(omnidexTab(forage("Ore"))).toBe("forageables");
    expect(omnidexTab(forage(null))).toBe("forageables");
  });

  it("prefers the book sub-category over the label and falls back to the label without one", () => {
    const sub = (subCategory: string, type: string | null) =>
      ({ kind: "forage", catalogNo: 1, subCategory, ...typed(type) }) as unknown as OmnidexEntity;
    expect(omnidexTab(sub("flowers", "Tree"))).toBe("flowers");
    expect(omnidexTab(sub("wild", "Flower"))).toBe("wild");
    expect(omnidexTab(sub("forageables", "Flower"))).toBe("forageables");
    expect(omnidexTab(sub("materials", "Tree"))).toBe("forageables");
    expect(omnidexTab(sub("unknown", "Tree"))).toBe("wild");
    expect(omnidexTab(sub("", "Flower"))).toBe("flowers");
    expect(omnidexTab(forage("Tree"))).toBe("wild");
  });

  it("flags materials so the gallery leaves them out of every tab", () => {
    expect(isOmnidexMaterial({ kind: "forage", subCategory: "materials" })).toBe(true);
    expect(isOmnidexMaterial({ kind: "forage", subCategory: "wild" })).toBe(false);
    expect(isOmnidexMaterial({ kind: "forage" })).toBe(false);
    expect(isOmnidexMaterial({ kind: "crop", subCategory: "materials" })).toBe(false);
    expect(listedIn("gallery", { kind: "forage", id: "forage.1", subCategory: "materials" })).toBe(false);
    expect(listedIn("gallery", { kind: "forage", id: "forage.2", subCategory: "forageables" })).toBe(true);
    expect(listedIn("gallery", { kind: "forage", id: "forage.3" })).toBe(true);
  });

  it("puts every listed fixture entry in exactly one known tab", () => {
    const listed = (["critter", "crop", "forage", "recipe"] as const).flatMap((kind) =>
      ((FIXTURES[kind] ?? []) as unknown as OmnidexEntity[]).filter((entity) => listedIn("gallery", entity)),
    );
    expect(listed.length).toBeGreaterThan(10);
    for (const entity of listed) {
      const tab = omnidexTab(entity);
      expect(OMNIDEX_TABS.filter((each) => each === tab)).toHaveLength(1);
      expect(omnidexCategoryOf(tab)).not.toBeNull();
    }
  });

  it("finds the category of a tab and translates old type links", () => {
    expect(omnidexCategoryOf("shore")).toBe("fauna");
    expect(omnidexCategoryOf("flowers")).toBe("plants");
    expect(omnidexCategoryOf("dishes")).toBe("food");
    expect(omnidexCategoryOf("nope")).toBeNull();
    expect(omnidexTabForType("fish")).toBe("aquatic");
    expect(omnidexTabForType("critter")).toBe("shore");
    expect(omnidexTabForType("forage")).toBe("forageables");
    expect(omnidexTabForType("flowers")).toBe("flowers");
  });
});

describe("Omnidex order", () => {
  it("orders by tab, then number, with unnumbered entries last in their tab", () => {
    const values = [
      omnidexOrder("dishes", 1),
      omnidexOrder("aquatic", 900),
      omnidexOrder("aquatic", 2),
      omnidexOrder("aquatic", 0),
      omnidexOrder("aquatic", null),
      omnidexOrder("land", 1),
    ];
    const sorted = [...values].sort((a, b) => a - b);
    expect(sorted).toEqual([
      omnidexOrder("aquatic", 2),
      omnidexOrder("aquatic", 900),
      omnidexOrder("aquatic", 0),
      omnidexOrder("aquatic", null),
      omnidexOrder("land", 1),
      omnidexOrder("dishes", 1),
    ]);
  });

  it("reads a number only when it is positive", () => {
    expect(omnidexNumber(12)).toBe(12);
    expect(omnidexNumber(0)).toBeNull();
    expect(omnidexNumber(undefined)).toBeNull();
    expect(omnidexNumber(Number.NaN)).toBeNull();
  });
});

describe("old type values", () => {
  it("covers every value the old Type filter accepted and lands each in real tabs", () => {
    expect(Object.keys(OMNIDEX_LEGACY_TYPES).sort()).toEqual(["bug", "critter", "crop", "dish", "fish", "forage"]);
    expect(OMNIDEX_LEGACY_TYPES.fish).toEqual(["aquatic"]);
    expect(OMNIDEX_LEGACY_TYPES.bug).toEqual(["land"]);
    expect(OMNIDEX_LEGACY_TYPES.critter).toEqual(["shore"]);
    expect(OMNIDEX_LEGACY_TYPES.crop).toEqual(["crops"]);
    expect(OMNIDEX_LEGACY_TYPES.forage).toEqual(["flowers", "wild", "forageables"]);
    expect(OMNIDEX_LEGACY_TYPES.dish).toEqual(["dishes"]);
    for (const tabs of Object.values(OMNIDEX_LEGACY_TYPES)) for (const tab of tabs) expect(OMNIDEX_TABS).toContain(tab);
  });
});
