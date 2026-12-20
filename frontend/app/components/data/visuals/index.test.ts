import { describe, expect, it, vi } from "vitest";
import { visualFor } from "./index";

vi.mock("./CreatureSizeBars", () => ({ CreatureSizeBars: () => null }));
vi.mock("./FlowerBreedingList", () => ({ FlowerBreedingList: () => null }));
vi.mock("./HairDyeGrid", () => ({ HairDyeGrid: () => null }));

describe("visualFor", () => {
  it("finds a registered visual for its sections only", () => {
    expect(visualFor("hair-dye", "combinations")).toBeDefined();
    expect(visualFor("hair-dye", "other")).toBeUndefined();
  });

  it("ignores keys that only exist on plain objects", () => {
    for (const key of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      expect(visualFor(key, "combinations")).toBeUndefined();
    }
  });
});
