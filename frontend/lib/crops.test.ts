import { describe, expect, it } from "vitest";
import { isCrop } from "./crops";

const row = (label: string, value: string) => ({ label: { eng: label }, value: { eng: value } });

describe("telling a crop from its data", () => {
  it("counts a gathered entry that names its crop, whatever its grade", () => {
    expect(isCrop({ kind: "crop" })).toBe(true);
    expect(isCrop({ kind: "forage", extra: [row("Crop", "Rice"), row("Grade", "Dreamcrown")] })).toBe(true);
  });

  it("does not count a tree or flower that is only grown from a seed, or a recipe about a crop", () => {
    expect(isCrop({ kind: "forage", extra: [row("Type", "Tree"), row("Grown from", "Apple Tree Seed"), row("Growth", "Seed → Tree")] })).toBe(false);
    expect(isCrop({ kind: "forage" })).toBe(false);
    expect(isCrop({ kind: "recipe", extra: [row("Crop", "Rice")] })).toBe(false);
  });
});
