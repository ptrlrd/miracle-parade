import { describe, expect, it } from "vitest";
import { giftWay } from "@/lib/gift-ways";
import type { ShopListing } from "@/lib/shop-listing";
import type { Entity, Recipe } from "@/types/game-data";

const listing = (sectionId: string, price: number, temporary = false) => ({ shop: sectionId, sectionId, price, currency: "Dough", currencyKey: "Dough", temporary }) as ShopListing;
const gift = (kind: string, extra: unknown[] = []) => ({ id: `${kind}.1`, kind, extra }) as unknown as Entity;
const dish = gift("recipe", [{ label: { eng: "Ingredients" }, value: { eng: "Potato + Pepper" } }]);
const card = { materials: [{ item: { id: "forage.1", kind: "forage" }, qty: 3 }] } as unknown as Recipe;

describe("how to get a loved gift", () => {
  it("names the regular shop before anything else", () => {
    expect(giftWay(gift("furniture"), [listing("event-sale", 90, true), listing("glenn", 230)], card)).toMatchObject({ type: "shop", listing: { price: 230 } });
  });

  it("uses the wardrobe that sells for Neighbors when no other shop has it", () => {
    expect(giftWay(gift("forage"), [listing("wardrobe", 500)], null)).toMatchObject({ type: "shop", listing: { sectionId: "wardrobe" } });
    expect(giftWay(gift("clothing"), [listing("wardrobe", 500), listing("loomix", 700)], null)).toMatchObject({ listing: { sectionId: "loomix" } });
  });

  it("skips a limited-time offer and says how to craft or cook it", () => {
    expect(giftWay(gift("furniture"), [listing("event-sale", 90, true)], card)).toEqual({ type: "craft", materials: card.materials });
    expect(giftWay(dish, [], null)).toEqual({ type: "cook", ingredients: { eng: "Potato + Pepper" } });
  });

  it("claims nothing when none of those apply", () => {
    expect(giftWay(gift("critter"), [], null)).toBeNull();
    expect(giftWay(gift("furniture"), [], { materials: [] } as unknown as Recipe)).toBeNull();
  });
});
