import { describe, expect, it } from "vitest";
import type { DataCell } from "@/lib/data-tables";
import type { FurnitureSketch } from "@/lib/furniture-index";
import { countsFor, furnitureRequest, furnitureRequests, requestAnchor, requestPieces } from "@/lib/furniture-request";
import type { Furniture, Recipe } from "@/types/game-data";

const FIBER = "material:natural-fiber";
const row: Record<string, DataCell> = {
  neighbor: [{ ref: "neighbor.1013", name: { eng: "Msafiri" } }],
  request: { eng: "1 piece of natural-fiber furniture", rus: "1 предмет мебели из ротанга" },
  details: { eng: "natural-fiber furniture" },
  category: { eng: "Furniture + Natural Fiber" },
};
const sketch = (id: string, no: number, more: Partial<FurnitureSketch> = {}): FurnitureSketch => ({
  id,
  no,
  leaf: null,
  sub: "furniture:seating",
  size: "1 × 1",
  colors: [],
  materials: [FIBER],
  way: { type: "craft" },
  source: null,
  details: null,
  set: null,
  ...more,
});
const recipe = (output: string, amounts: number[], source = "Memo Task Reward") =>
  ({
    output: { kind: "furniture", id: output },
    materials: amounts.map((qty, at) => ({ item: { kind: "forage", id: `forage.${at}` }, qty })),
    extra: [{ label: { eng: "Obtained from" }, value: { eng: source } }],
  }) as unknown as Recipe;

describe("a request for a kind of furniture", () => {
  it("is read from the category and keeps the game's own words", () => {
    const request = furnitureRequest(row)!;
    expect(request).toMatchObject({ slug: "natural-fiber", material: FIBER, neighbor: "neighbor.1013" });
    expect(request.request.rus).toBe("1 предмет мебели из ротанга");
    expect(requestAnchor(request)).toBe("request-natural-fiber");
  });

  it("is not made up for a request that asks for something else", () => {
    expect(furnitureRequest({ ...row, category: { eng: "Crop" } })).toBeNull();
    expect(furnitureRequests({ title: {}, sections: [{ id: "all", title: {}, columns: [], rows: [{ ...row, category: { eng: "Fish" } }, row] }] })).toHaveLength(1);
    expect(furnitureRequests(null)).toEqual([]);
  });

  it("counts a piece of that material unless it is a floor, wall or bridge", () => {
    const request = furnitureRequest(row)!;
    const piece = (sub: string, leaf: string | null, material = FIBER) =>
      ({ materials: { value: [material] }, subType: { value: sub }, leafType: { value: leaf } }) as unknown as Furniture;
    expect(countsFor(piece("furniture:seating", null), request)).toBe(true);
    expect(countsFor(piece("furniture:seating", null, "material:wood"), request)).toBe(false);
    expect(countsFor(piece("furniture:flooring", null), request)).toBe(false);
    expect(countsFor(piece("furniture:wall", null), request)).toBe(false);
    expect(countsFor(piece("furniture:infrastructure", "furniture:bridge"), request)).toBe(false);
  });

  it("offers the three cheapest pieces for sale and the easiest one to craft", () => {
    const sold = { way: { type: "price", amount: 1, currency: "Dough", currencyKey: "Dough", dough: true } } as const;
    const sketches = [
      sketch("furniture.1", 1, sold),
      sketch("furniture.2", 2, sold),
      sketch("furniture.3", 3, sold),
      sketch("furniture.4", 4, sold),
      sketch("furniture.5", 5, { ...sold, sub: "furniture:wall" }),
      sketch("furniture.10", 10),
      sketch("furniture.11", 11),
      sketch("furniture.12", 12),
      sketch("furniture.13", 13),
    ];
    const prices = new Map([["furniture.1", 400], ["furniture.2", 40], ["furniture.3", 210], ["furniture.4", 150], ["furniture.5", 10], ["furniture.99", 5]]);
    const recipes = [
      recipe("furniture.10", [1, 1], "Starsea Call"),
      recipe("furniture.11", [1, 1, 1]),
      recipe("furniture.12", [3]),
      recipe("furniture.13", [3]),
    ];
    expect(requestPieces({ material: FIBER }, sketches, prices, recipes)).toEqual({
      buy: [
        { id: "furniture.2", price: 40 },
        { id: "furniture.4", price: 150 },
        { id: "furniture.3", price: 210 },
      ],
      craft: "furniture.12",
    });
  });

  it("offers nothing when no piece fits", () => {
    expect(requestPieces({ material: "material:glass" }, [sketch("furniture.1", 1)], new Map(), [])).toEqual({ buy: [], craft: null });
  });
});
