import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { seedSource, soldNames } from "@/lib/seed-source";

const shops: DataTable = {
  title: {},
  sections: [
    {
      id: "glenn-flower-tree-seeds",
      title: {},
      columns: [],
      rows: [{ item: [{ name: { eng: "White Lily Seeds" } }], price: 2 }],
    },
  ],
};
const sold = soldNames(shops);

describe("where flower seeds come from", () => {
  it("says shop only for seeds a shop sells", () => {
    expect(seedSource("lily", "White Lily Seeds", sold)).toBe("shop");
  });

  it.each([
    ["dwarf dahlia", "hexiaChest"],
    ["stock", "hexiaChest"],
    ["bellflower", "hexiaChest"],
    ["canna", "taffehChest"],
    ["moss rose", "taffehChest"],
    ["agapanthus", "taffehChest"],
    ["winter adonis", "snowfallChest"],
  ])("knows %s seeds come from a chest", (species, chest) => {
    expect(seedSource(species, `Purple ${species} Seeds`, sold)).toBe(chest);
  });

  it("lets a shop win once it starts selling the seed", () => {
    expect(seedSource("stock", "Pink Stock Seeds", new Set(["pink stock seeds"]))).toBe("shop");
  });

  it("claims nothing for a seed no source is known for, unless the shops can't be read", () => {
    expect(seedSource("tulip", "Red Tulip Seeds", sold)).toBe("unknown");
    expect(seedSource("tulip", "Red Tulip Seeds", soldNames(null))).toBe("shop");
  });
});
