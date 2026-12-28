import { describe, expect, it } from "vitest";
import type { Furniture } from "@/types/game-data";
import { pieceNoun } from "./piece-noun";

const noun = (name: string, category: string, subCategory: string, leaf: string | null = null) =>
  pieceNoun({ name: { eng: name }, category, subCategory, leafType: { value: leaf } } as Pick<
    Furniture,
    "name" | "category" | "subCategory" | "leafType"
  >);

describe("pieceNoun", () => {
  it("tells paths, decals, bridges and steps apart", () => {
    const of = (name: string, leaf: string | null = null) => noun(name, "other", "Paths & Bridges", leaf)?.noun;
    expect(of("Simple Brick Path")).toBe("path");
    expect(of("Aeroplane Chess")).toBe("decal");
    expect(of("Park Arch Bridge", "furniture:bridge")).toBe("bridge");
    expect(of("Park Stone Steps", "furniture:incline")).toBe("steps");
    expect(of("Grassy Ramp", "furniture:incline")).toBe("ramp");
  });

  it("puts street, farm, playground and outdoor pieces on the planet, whatever their category", () => {
    for (const [category, sub] of [
      ["decor", "Street Decor"],
      ["decor", "Farm Decor"],
      ["decor", "Playground Decor"],
      ["outdoor", "Water Features"],
      ["outdoor", "Something New"],
      ["greenery", "Landscape Plants"],
    ]) {
      expect(noun("Sample", category, sub)?.key).toBe("detail.lead.furniturePlanet");
    }
    expect(noun("Laneway Streetlamp", "functional", "Lighting", "furniture:streetlamp")?.noun).toBe("streetlamp");
  });

  it("names placeable tools", () => {
    expect(noun("DIY Bench", "other", "Crafting Tables", "furniture:workbench")).toEqual({
      key: "detail.lead.furnitureTool",
      noun: "workbench",
    });
  });

  it("leaves indoor pieces to the usual sentence", () => {
    expect(noun("Koin Bank", "decor", "Home Goods", "furniture:craft")).toBeNull();
    expect(noun("Toolbox", "basic", "Storage Containers", "furniture:storage-box")).toBeNull();
    expect(noun("Floor Lamp", "functional", "Lighting", "furniture:floor-lamp")).toBeNull();
  });
});
