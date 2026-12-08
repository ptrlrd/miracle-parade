import { describe, expect, it } from "vitest";
import type { Entity, Furniture, FurnitureSet, OutfitSet } from "@/types/game-data";
import { buyTotal, setPage, type SetKind } from "./sets";

function piece(slug: string, buyPrice?: number | null): Furniture {
  return {
    id: `furniture.${slug}`,
    slug,
    kind: "furniture",
    catalogNo: 1,
    name: { eng: slug },
    description: { eng: "" },
    visibility: "public",
    setTheme: { value: null },
    category: "other",
    size: { value: null },
    sellPrice: { value: null },
    ...(buyPrice === undefined ? {} : { buyPrice: { value: buyPrice } }),
  };
}

function set(kind: SetKind, name: string): FurnitureSet | OutfitSet {
  return {
    id: `${kind}.${name}`,
    slug: name,
    kind,
    catalogNo: 1,
    name: { eng: name },
    description: { eng: "" },
    visibility: "public",
    pieces: [],
  };
}

describe("buyTotal", () => {
  it("adds up the buy price of every piece", () => {
    expect(buyTotal([piece("lamp", 300), piece("bed", 1200)])).toBe(1500);
  });

  it("gives no total when any piece has no known buy price", () => {
    expect(buyTotal([piece("lamp", 300), piece("bed")])).toBeNull();
    expect(buyTotal([piece("lamp", 300), piece("rug", null)])).toBeNull();
    expect(buyTotal([])).toBeNull();
  });
});

describe("setPage", () => {
  const sets: Entity[] = [
    set("furniture-set", "Stargazer"),
    set("furniture-set", "Cottage"),
    set("outfit-set", "Clover Stroll"),
  ];

  it("finds the set of the right kind by its English name", () => {
    expect(setPage(sets, "furniture-set", " stargazer ", false)?.slug).toBe("Stargazer");
    expect(setPage(sets, "outfit-set", "Stargazer", false)).toBeUndefined();
  });

  it("falls back to the only set of that kind when the name is the only one asked about", () => {
    expect(setPage(sets, "outfit-set", "Renamed", true)?.slug).toBe("Clover Stroll");
    expect(setPage(sets, "outfit-set", "Renamed", false)).toBeUndefined();
    expect(setPage(sets, "furniture-set", "Renamed", true)).toBeUndefined();
  });
});
