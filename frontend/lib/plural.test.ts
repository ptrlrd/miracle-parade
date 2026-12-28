import { describe, expect, it } from "vitest";
import { localize } from "@/lib/localize";
import { countedIn } from "@/lib/shop-listing";
import { counted, isPlural, pluralOf } from "./plural";

describe("English plurals", () => {
  it("counts every currency of the game", () => {
    const names = ["Footprint", "Omni-Voucher", "Bazaar Jelly", "Neighbor Outfit Token", "White Archiboo", "Starberry", "Block", "Curio Block"];
    expect(names.map(counted)).toEqual([
      "Footprints",
      "Omni-Vouchers",
      "Bazaar Jellies",
      "Neighbor Outfit Tokens",
      "White Archiboos",
      "Starberries",
      "Blocks",
      "Curio Blocks",
    ]);
    for (const name of ["Dough", "Yarn", "Curio Cloth", "Kudos Jelly"]) expect(counted(name)).toBe(name);
  });

  it("counts fruits and their trees", () => {
    const names = ["Plum", "Plum Tree", "Mango", "Avocado", "Apple", "Cactus", "Cactus Fruit", "Bamboo", "Bamboo Shoot"];
    expect(names.map(pluralOf)).toEqual([
      "Plums",
      "Plum Trees",
      "Mangoes",
      "Avocados",
      "Apples",
      "Cacti",
      "Cactus Fruit",
      "Bamboo",
      "Bamboo Shoots",
    ]);
  });

  it("knows which clothing names are plural", () => {
    expect(["Sunny Orange Sneakers", "Chic Black Cat-Eye Sunglasses"].every(isPlural)).toBe(true);
    expect(["Sleepymoon Nightgown", "Daisy Dress"].some(isPlural)).toBe(false);
  });

  it("changes a currency only in English", () => {
    const footprint = { eng: "Footprint", deu: "Fußabdruck" };
    expect(countedIn(footprint, "eng")).toBe("Footprints");
    expect(countedIn(footprint, "deu")).toBe("Fußabdruck");
    expect(countedIn({ eng: "Footprint" }, "deu")).toBe(localize({ eng: "Footprint" }, "deu"));
  });
});
