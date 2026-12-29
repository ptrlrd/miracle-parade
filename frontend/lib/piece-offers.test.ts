import { describe, expect, it } from "vitest";
import type { Clothing, Localized } from "@/types/game-data";
import type { DataTable } from "./data-tables";
import { offerFor, pieceOffers, totalFor } from "./piece-offers";

const eng = (text: string): Localized => ({ eng: text });
const clothes = (id: number, sources: unknown[] = []) =>
  ({ id: `clothing.${id}`, kind: "clothing", slug: `c${id}`, name: eng(`Piece ${id}`), sources: { game: sources, value: sources } }) as unknown as Clothing;
const row = (id: number, price: number, currency: string) => ({
  item: [{ ref: `clothing.${id}`, name: eng(`Piece ${id}`) }],
  price,
  currency: eng(currency),
});
const table = {
  title: eng("Shops"),
  sections: [
    { id: "loomix-featured-outfits", title: eng("Loomix Mart: Featured outfits"), columns: [], rows: [row(1, 7000, "Footprint")] },
    { id: "wardrobe", title: eng("Neighbor Wardrobe"), columns: [], rows: [row(1, 2330, "Neighbor Outfit Token"), row(2, 90, "Neighbor Outfit Token")] },
  ],
} as unknown as DataTable;
const offers = pieceOffers(
  [
    clothes(1),
    clothes(2),
    clothes(3, [{ type: "shop", label: eng("Glenn's Goods"), price: 360, currency: eng("Dough") }]),
    clothes(4, [{ type: "reward", label: eng("Birthday Event Reward") }]),
    clothes(5),
  ],
  table,
  "eng",
);

describe("prices for each wearer", () => {
  it("never mixes a Neighbor's price with the player's", () => {
    expect(offerFor(offers, "neighbors", 1)).toEqual({ shop: "Neighbor Wardrobe", price: 2330, currency: "Neighbor Outfit Tokens" });
    expect(offerFor(offers, "you", 1)).toEqual({ shop: "Loomix Mart", price: 7000, currency: "Footprints" });
    expect(offerFor(offers, "you", 2)).toBeNull();
  });

  it("falls back to the wiki's source for the player only", () => {
    expect(offerFor(offers, "you", 3)).toEqual({ shop: "Glenn's Goods", price: 360, currency: "Dough" });
    expect(offerFor(offers, "neighbors", 3)).toBeNull();
    expect(offerFor(offers, "you", 4)).toEqual({ shop: "Birthday Event Reward" });
    expect(offerFor(offers, "you", 5)).toBeNull();
  });

  it("still works without the shop table", () => {
    const bare = pieceOffers([clothes(1), clothes(3, [{ type: "shop", label: eng("Glenn's Goods") }])], null, "eng");
    expect(offerFor(bare, "neighbors", 1)).toBeNull();
    expect(offerFor(bare, "you", 3)).toEqual({ shop: "Glenn's Goods" });
  });
});

describe("the total", () => {
  it("adds up one line per currency and counts pieces with no price", () => {
    expect(totalFor(offers, "neighbors", [1, 2, 3])).toEqual({
      lines: [{ currency: "Neighbor Outfit Tokens", price: 2420 }],
      missing: 1,
    });
    expect(totalFor(offers, "you", [1, 3, 4])).toEqual({
      lines: [
        { currency: "Footprints", price: 7000 },
        { currency: "Dough", price: 360 },
      ],
      missing: 1,
    });
  });
});
