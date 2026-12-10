import { describe, expect, it } from "vitest";
import { parseStarPrices } from "./profit";
import { rarityTier } from "./rarity";

describe("rarity tiers", () => {
  it("names the tier a creature's rating stands for", () => {
    expect(rarityTier(null)).toBe("common");
    expect(rarityTier(undefined)).toBe("common");
    expect(rarityTier(1)).toBe("common");
    expect(rarityTier(2)).toBe("rare");
    expect(rarityTier(3)).toBe("stellar");
    expect(rarityTier(4)).toBeNull();
    expect(rarityTier(5)).toBeNull();
  });

  it("reads a price for each catch size", () => {
    expect(parseStarPrices("★ 220 · ★★ 242 · ★★★ 286")).toEqual([220, 242, 286]);
    expect(parseStarPrices("220")).toEqual([]);
  });
});
