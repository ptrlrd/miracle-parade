import { describe, expect, it, vi } from "vitest";

const wallpaper = (id: string, slug: string) => ({
  id: `furniture.${id}`,
  slug,
  kind: "furniture",
  name: { eng: slug },
  category: "fixtures",
  size: { value: { w: 1, h: 1 } },
  setTheme: { value: null },
  buyPrice: { value: 1090 },
  extra: [],
});

const row = (ref: string, price: number, currency: string) => ({
  item: [{ ref, name: { eng: ref } }],
  price,
  currency: { eng: currency },
});

vi.mock("@/lib/api", () => ({
  listEntities: async () => [wallpaper("1", "listed"), wallpaper("2", "footprints"), wallpaper("3", "unsold")],
}));
vi.mock("@/lib/data-tables", () => ({
  getModelIndex: async () => new Set<string>(),
  getDataTable: async () => ({
    title: { eng: "Shops" },
    sections: [
      {
        id: "glenn-walls",
        title: { eng: "Glenn's Goods: Walls" },
        columns: [],
        rows: [row("furniture.1", 900, "Dough"), row("furniture.2", 600, "Footprint")],
      },
    ],
  }),
}));

import { getPlannerPieces } from "./planner-furniture";

describe("house planner prices", () => {
  it("prices a piece at its Dough listing and leaves everything else unpriced", async () => {
    const pieces = await getPlannerPieces("eng");
    const byId = Object.fromEntries(pieces.map((piece) => [piece.id, piece.price]));
    expect(byId).toEqual({ "1": 900, "2": undefined, "3": undefined });
  });
});
