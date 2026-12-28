import { describe, expect, it } from "vitest";
import { dishTags, giftMatches, giftTags } from "@/lib/gift-match";
import type { Clothing, DishSlot, Furniture, Neighbor } from "@/types/game-data";

const slot = (...classKeys: string[]) => ({ options: classKeys.map((classKey) => ({ classKey })) }) as unknown as DishSlot;
const neighbor = (slug: string, no: number, more: Partial<Record<"likedTags" | "dislikedTags" | "lovedGifts" | "likedGifts" | "dislikedGifts", string[]>> = {}) =>
  ({
    id: slug,
    slug,
    catalogNo: no,
    likedTags: { value: more.likedTags ?? null },
    dislikedTags: { value: more.dislikedTags ?? null },
    lovedGifts: (more.lovedGifts ?? []).map((id) => ({ id })),
    likedGifts: (more.likedGifts ?? []).map((id) => ({ id })),
    dislikedGifts: (more.dislikedGifts ?? []).map((id) => ({ id })),
  }) as unknown as Neighbor;
const slugs = (list: { neighbor: Neighbor }[]) => list.map((each) => each.neighbor.slug);
const stew = { id: "recipe.1" };

describe("what a dish is as a gift", () => {
  it("is its type and what it always needs, whatever you cook it with", () => {
    expect(dishTags("Stew", [slot("fruit"), slot("grains")])).toEqual(["dish:stew", "ingredient:contains-fruit"]);
    expect(dishTags("Main Dish", [slot("tomato"), slot("shrimp"), slot("crab")])).toEqual(["ingredient:contains-tomato", "ingredient:contains-seafood"]);
  });

  it("makes no claim for a slot that can go without the fruit", () => {
    expect(dishTags("Main Dish", [slot("fruit", "flower"), slot("mushroom")])).toEqual([]);
  });
});

const tagged = (kind: string, more: Record<string, unknown>) =>
  ({ kind, ...Object.fromEntries(Object.entries(more).map(([key, value]) => [key, { value }])) }) as unknown as Furniture & Clothing;

describe("what a piece is as a gift", () => {
  it("counts its types, colors and materials, but no style on furniture", () => {
    const bench = { slot: "furniture:seating", leafType: "furniture:bench", colors: ["color:brown"], materials: ["material:wood"], styles: ["style:classic"] };
    expect(giftTags(tagged("furniture", bench))).toEqual(["furniture:seating", "furniture:bench", "color:brown", "material:wood"]);
    expect(giftTags(tagged("clothing", { slot: "clothing:headwear", styles: ["style:classic"] }))).toEqual(["clothing:headwear", "style:classic"]);
  });

  it("never offers a hairstyle or eyes as a gift", () => {
    expect(giftTags(tagged("clothing", { slot: "clothing:hairstyle", colors: ["color:blue"] }))).toEqual([]);
    expect(giftTags(tagged("clothing", { slot: "clothing:eyes", colors: ["color:blue"] }))).toEqual([]);
  });
});

describe("who would like a gift", () => {
  it("shows a loved gift once, under loves", () => {
    const found = giftMatches(stew, ["dish:stew"], [neighbor("harpeno", 1, { lovedGifts: ["recipe.1"], likedTags: ["dish:stew"] })]);
    expect([slugs(found.loves), slugs(found.likes), slugs(found.dislikes)]).toEqual([["harpeno"], [], []]);
  });

  it("lets an exact loved gift beat a disliked tag, and an exact disliked gift beat a liked tag", () => {
    const found = giftMatches(stew, ["dish:drink"], [
      neighbor("tika", 1, { lovedGifts: ["recipe.1"], dislikedTags: ["dish:drink"] }),
      neighbor("msafiri", 2, { dislikedGifts: ["recipe.1"], likedTags: ["dish:drink"] }),
    ]);
    expect([slugs(found.loves), slugs(found.likes), slugs(found.dislikes)]).toEqual([["tika"], [], ["msafiri"]]);
  });

  it("leaves out a Neighbor whose tags match both ways", () => {
    const both = neighbor("medowlyn", 1, { likedTags: ["ingredient:contains-tomato"], dislikedTags: ["ingredient:contains-seafood"] });
    const found = giftMatches(stew, ["ingredient:contains-tomato", "ingredient:contains-seafood"], [both]);
    expect(found).toEqual({ loves: [], likes: [], dislikes: [] });
  });

  it("puts the strongest reason first, then the Neighbor order", () => {
    const found = giftMatches(stew, ["ingredient:contains-seafood", "dish:grilled-dish"], [
      neighbor("late", 3, { likedTags: ["dish:grilled-dish"] }),
      neighbor("weak", 1, { likedTags: ["ingredient:contains-seafood"] }),
      neighbor("early", 2, { likedTags: ["ingredient:contains-seafood", "dish:grilled-dish"] }),
    ]);
    expect(slugs(found.likes)).toEqual(["early", "late", "weak"]);
    expect(found.likes[0].tags).toEqual(["dish:grilled-dish", "ingredient:contains-seafood"]);
  });
});
