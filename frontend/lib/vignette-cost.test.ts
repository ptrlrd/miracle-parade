import { describe, expect, it } from "vitest";
import type { ShopListing } from "@/lib/shop-listing";
import { costKey, pieceWay, vignetteCost, type PieceWay } from "@/lib/vignette-cost";
import type { Entity } from "@/types/game-data";

const listing = (price: number, currencyKey: string, temporary = false): ShopListing => ({
  shop: "Shop",
  sectionId: temporary ? "glenn-offers" : "glenn-furniture",
  price,
  currency: currencyKey,
  currencyKey,
  temporary,
});
const piece = (recipe: boolean, source?: string) =>
  ({
    kind: "furniture",
    ...(recipe ? { recipe: { kind: "recipe", id: "recipe.1" } } : {}),
    extra: source ? [{ label: { eng: "Obtained from" }, value: { eng: source } }] : [],
  }) as unknown as Entity;
const dough = (each: number): PieceWay => ({ type: "dough", each });

describe("how a Vignette piece is paid for", () => {
  it("uses the regular Dough price and never the half-price offer", () => {
    expect(pieceWay(piece(true), [listing(360, "Dough", true), listing(720, "Dough")], "eng")).toEqual({ type: "dough", each: 720 });
    expect(pieceWay(piece(true), [listing(360, "Dough", true)], "eng")).toEqual({ type: "craft" });
  });

  it("is crafted when only another currency buys it", () => {
    expect(pieceWay(piece(true), [listing(400, "Footprint")], "eng")).toEqual({ type: "craft" });
  });

  it("names the source of a piece no one sells or crafts", () => {
    expect(pieceWay(piece(false, "Memo Task Reward"), [], "eng")).toMatchObject({ type: "source", short: { key: "memo" } });
    expect(pieceWay(piece(false), [], "eng")).toBeNull();
  });
});

describe("what a Vignette setup costs", () => {
  it("counts every copy of a piece", () => {
    const cost = vignetteCost([{ way: dough(390) }, { qty: 5, way: dough(340) }, { way: { type: "source", label: "Memo", labelKey: "Memo" } }])!;
    expect(cost).toEqual({ dough: 2090, sold: 6, crafted: 0, other: 1 });
    expect(costKey(cost)).toBe("costSoldOther");
  });

  it("says which kinds of pieces it has", () => {
    const craft: PieceWay = { type: "craft" };
    const key = (items: { qty?: number; way?: PieceWay }[]) => costKey(vignetteCost(items)!);
    expect(key([{ way: dough(1) }])).toBe("costSold");
    expect(key([{ way: dough(1) }, { way: craft }])).toBe("costSoldCraft");
    expect(key([{ way: craft }])).toBe("costAllCrafted");
    expect(key([{}])).toBe("costOther");
    expect(key([{ way: craft }, {}])).toBe("costCraftOther");
    expect(key([{ way: craft }, {}, { way: dough(1) }])).toBe("costMixed");
  });

  it("has no cost when the setup names no piece", () => {
    expect(vignetteCost([])).toBeNull();
  });
});
