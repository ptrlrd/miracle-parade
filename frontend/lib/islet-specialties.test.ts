import { describe, expect, it } from "vitest";
import type { Entity } from "@/types/game-data";
import { isletOpening, namedSpecialties, rankedSpecialties, tierChances } from "./islet-specialties";

const row = (label: string, value: string) => ({ label: { eng: label }, value: { eng: value } });
const thing = (name: string, type: string, catalogNo: number) =>
  ({ id: `forage.${catalogNo}`, kind: "forage", catalogNo, name: { eng: name }, extra: [row("Type", type)] }) as unknown as Entity;
const crop = (name: string, grade: string, catalogNo: number) =>
  ({ id: `crop.${catalogNo}`, kind: "crop", catalogNo, name: { eng: name }, extra: [row("Grade", grade)] }) as unknown as Entity;
const names = (list: readonly Entity[]) => list.map((each) => each.name.eng);

describe("what an islet is known for", () => {
  it("names a tree before the flowers and one color per flower, the lowest catalog number", () => {
    const cactus = [
      thing("Orange Canna", "Flower", 935),
      thing("Yellow Canna", "Flower", 936),
      thing("Red Canna", "Flower", 830),
      thing("Cactus", "Tree", 429),
    ];
    expect(names(namedSpecialties(cactus))).toEqual(["Cactus", "Red Canna"]);
    expect(names(namedSpecialties(cactus.slice(0, 3)))).toEqual(["Red Canna"]);
  });

  it("orders trees, ore, crops, shrubs and flowers, and stops at three", () => {
    const mixed = [
      thing("White Winter Adonis", "Flower", 845),
      thing("Heavenly Bamboo Shrub", "Shrub", 447),
      crop("Blueberry", "Regular", 723),
      thing("Quartz", "Ore", 798),
      thing("Ginkgo", "Tree", 348),
    ];
    expect(names(rankedSpecialties(mixed))).toEqual([
      "Ginkgo", "Quartz", "Blueberry", "Heavenly Bamboo Shrub", "White Winter Adonis",
    ]);
    expect(names(namedSpecialties(mixed))).toEqual(["Ginkgo", "Quartz", "Blueberry"]);
  });

  it("drops the Strange and Plump grades of a crop", () => {
    const grades = [crop("Strange Blueberry", "Strange", 724), crop("Plump Blueberry", "Plump", 725), crop("Blueberry", "Regular", 723)];
    expect(names(namedSpecialties(grades))).toEqual(["Blueberry"]);
  });

  it("keeps two flowers that only share a color", () => {
    expect(names(namedSpecialties([thing("White Canna", "Flower", 1), thing("White Agapanthus", "Flower", 2)]))).toHaveLength(2);
  });
});

describe("when an islet opens and how its version is picked", () => {
  it("reads the two known rules and leaves any other one alone", () => {
    expect(isletOpening({ eng: "From the start" })).toEqual({ type: "start" });
    expect(isletOpening({ eng: "After landing on 8 different Islets" })).toEqual({ type: "landings", count: 8 });
    expect(isletOpening({ eng: "Finish a quest" })).toEqual({ type: "other" });
    expect(isletOpening(null)).toBeNull();
  });

  it("lists chances only when there is more than one tier", () => {
    expect(tierChances("Tier 1 55% · Tier 2 35% · Tier 3 10%")).toEqual(["Tier 1 55%", "Tier 2 35%", "Tier 3 10%"]);
    expect(tierChances("Tier 1 100%")).toEqual([]);
    expect(tierChances("")).toEqual([]);
  });
});
