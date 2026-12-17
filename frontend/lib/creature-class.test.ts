import { describe, expect, it } from "vitest";
import type { Entity } from "@/types/game-data";
import { classHref, creatureClassName, groupByClass, typeWithClass } from "./creature-class";

function creature(id: string, category: string, classKey?: string, name?: Record<string, string>): Entity {
  return { id, kind: "critter", category, classKey, creatureClass: name } as unknown as Entity;
}

const oyster = creature("critter.1", "critter", "shellfish", { eng: "Shellfish", jpn: "貝類" });
const trout = creature("critter.2", "fish", "freshwater-fish", { eng: "Freshwater Fish" });
const moth = creature("critter.3", "bug");

describe("the ingredient class of a creature", () => {
  it("is named in the reader's language, falling back to English", () => {
    expect(creatureClassName(oyster, "jpn")).toBe("貝類");
    expect(creatureClassName(trout, "jpn")).toBe("Freshwater Fish");
    expect(creatureClassName(moth, "eng")).toBeNull();
    expect(creatureClassName({ kind: "crop" } as unknown as Entity, "eng")).toBeNull();
  });

  it("joins the type word, and stands alone for fish", () => {
    expect(typeWithClass(oyster, "Animal", "eng")).toBe("Animal · Shellfish");
    expect(typeWithClass(trout, "Fish", "eng")).toBe("Freshwater Fish");
    expect(typeWithClass(moth, "Bug", "eng")).toBe("Bug");
  });

  it("links to the gallery filtered on the class", () => {
    expect(classHref("sea-urchin")).toBe("/gallery?class=sea-urchin");
  });

  it("groups creatures by class in the order they arrive", () => {
    const clam = creature("critter.4", "critter", "shellfish", { eng: "Shellfish" });
    const groups = groupByClass([oyster, trout, clam, { kind: "crop", id: "crop.1" } as unknown as Entity]);
    expect(groups.map((group) => [group.key, group.creatures.map((c) => c.id)])).toEqual([
      ["shellfish", ["critter.1", "critter.4"]],
      ["freshwater-fish", ["critter.2"]],
    ]);
  });
});
