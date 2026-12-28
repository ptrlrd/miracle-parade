import { describe, expect, it } from "vitest";
import { materialLines, pieceSource, pieceWay, sumMaterials } from "@/lib/piece-terms";
import type { ShopListing } from "@/lib/shop-listing";
import type { Entity, Furniture } from "@/types/game-data";

const piece = (more: object) => ({ id: "furniture.1", kind: "furniture", name: { eng: "Piece" }, extra: [], ...more }) as unknown as Furniture;
const line = (type: string, label: string, price?: number, currency?: string) => ({
  type,
  label: { eng: label },
  ...(price ? { price, currency: { eng: currency } } : {}),
});
const listing = { shop: "Glenn's Goods", sectionId: "glenn-furniture", price: 380, currency: "Dough", currencyKey: "Dough", temporary: false } as ShopListing;
const manna = [{ name: { eng: "Manna" } }];

describe("what a piece costs and where it comes from", () => {
  it("prefers the shop, then a price in the piece's own source, then crafting", () => {
    const recipe = { recipe: { kind: "recipe", id: "recipe.1" } };
    const call = { sources: { value: [line("starsea-call", "Starsea Call", 50, "Block")] } };
    expect(pieceWay(piece({ ...recipe, ...call }), [listing], "eng")).toMatchObject({ type: "price", amount: 380, dough: true });
    expect(pieceWay(piece({ ...recipe, ...call }), [], "eng")).toMatchObject({ type: "price", amount: 50, currencyKey: "Block", dough: false });
    expect(pieceWay(piece(recipe), [], "eng")).toEqual({ type: "craft" });
    expect(pieceWay(piece({}), [], "eng")).toBeNull();
  });

  it("names the giver only while that Neighbor is public", () => {
    const gift = piece({ sources: { value: [line("crafting", "Crafting at the DIY Bench"), line("neighbor", "Gift from Manna")] } });
    expect(pieceSource(gift, [], "eng", manna)).toBe("Gift from Manna");
    expect(pieceSource(gift, [], "eng", [])).toBe("");
    expect(pieceSource(gift, [listing], "eng", [])).toBe("Glenn's Goods");
  });

  it("adds up materials and skips one that has no public page", () => {
    const wood = { id: "forage.1", name: { eng: "Wood" } } as Entity;
    const known = new Map([[wood.id, wood]]);
    const ref = (id: string, qty: number) => ({ item: { kind: "forage" as const, id }, qty });
    const first = materialLines([ref("forage.1", 3), ref("forage.hidden", 9)], known);
    expect(first).toEqual([{ id: "forage.1", name: { eng: "Wood" }, qty: 3 }]);
    expect(sumMaterials([first, [{ id: "forage.2", name: { eng: "Stone" }, qty: 5 }], first])).toMatchObject([
      { id: "forage.1", qty: 6 },
      { id: "forage.2", qty: 5 },
    ]);
  });
});
