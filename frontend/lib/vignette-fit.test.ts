import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { fittingVignettes } from "@/lib/vignette-fit";

const setup = (name: string, stars: number, number: number, more: object = {}) => ({ name: { eng: name }, stars, number, status: "live", ...more });
const table: DataTable = {
  title: {},
  sections: [
    {
      id: "story", title: {}, columns: [],
      rows: [
        setup("Bistro", 3, 12, { other: { eng: "Table x2; Seat x4", deu: "Tisch x2; Sitz x4" } }),
        setup("Seating Nook", 1, 1, { items: [{ ref: "furniture.1636", name: {} }] }),
        setup("Picnic Meadow", 1, 2, { other: { eng: "Table x1; Seat x1", deu: "Tisch x1; Sitz x1" } }),
        setup("Workstation", 2, 32, { other: { eng: "Table x1; Computer placed on a table x1" } }),
        setup("Transit Stop", 1, 40, { other: { eng: "Seat x1" }, status: "testMarked" }),
        setup("Flowerbed", 1, 5, { other: { eng: "Any Flower x6" } }),
      ],
    },
    { id: "decorating-skill", title: {}, columns: [], rows: [{ level: 1 }] },
  ],
};
const piece = (id: string, subType: string, leafType: string | null = null) => ({ id, subType: { value: subType }, leafType: { value: leafType } });
const named = (list: ReturnType<typeof fittingVignettes>) => list.map((each) => [each.name, each.countsAs]);

describe("Vignettes a piece works in", () => {
  it("puts a Vignette that names the piece first, then the ones with fewest stars", () => {
    expect(named(fittingVignettes(table, piece("furniture.1636", "furniture:seating"), "eng"))).toEqual([
      ["Seating Nook", null],
      ["Picnic Meadow", "Seat"],
      ["Bistro", "Seat"],
    ]);
  });

  it("never shows a Vignette marked as a test", () => {
    const shown = fittingVignettes(table, piece("furniture.9", "furniture:seating"), "eng");
    expect(shown.map((each) => each.name)).not.toContain("Transit Stop");
  });

  it("matches a part of a category by its own type and keeps the word of the page's language", () => {
    expect(named(fittingVignettes(table, piece("furniture.9", "furniture:entertainment", "furniture:computer"), "eng"))).toEqual([["Workstation", "Computer"]]);
    expect(fittingVignettes(table, piece("furniture.9", "furniture:seating"), "deu")[0].countsAs).toBe("Sitz");
    expect(fittingVignettes(table, piece("furniture.9", "furniture:entertainment"), "eng")).toEqual([]);
  });

  it("links to the same address as the Vignettes page, test rows counted", () => {
    expect(fittingVignettes(table, piece("furniture.1636", "furniture:seating"), "eng")[0].id).toBe("seating-nook");
  });
});
