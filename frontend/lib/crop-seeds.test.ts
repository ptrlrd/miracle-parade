import { describe, expect, it } from "vitest";
import type { DataMention, DataSection, DataTable } from "@/lib/data-tables";
import { gradeMention, seedListings, seedOffer } from "./crop-seeds";

const DOUGH = { eng: "Dough" };

function seedRow(name: string, price = 2, extra: Record<string, number> = { level: 1, limit: 20 }) {
  return { item: [{ name: { eng: name } }], price, currency: DOUGH, ...extra };
}

function shopSection(id: string, title: string, rows: ReturnType<typeof seedRow>[]): DataSection {
  return { id, title: { eng: title }, columns: [], rows };
}

const SHOPS: DataTable = {
  title: { eng: "Shops" },
  sections: [
    shopSection("glenn-crop-seeds-daily", "Glenn's Goods: Crop seeds (daily picks)", [seedRow("Carrot Seeds", 3)]),
    shopSection("glenn-crop-seeds", "Glenn's Goods: Crop seeds", [seedRow("Carrot Seeds"), seedRow("Wheat Seeds")]),
    shopSection("glenn-flower-tree-seeds", "Glenn's Goods: Flower and tree seeds", [seedRow("Plum Seed")]),
  ],
};

describe("seed offers", () => {
  it("joins a seed name to the shop row that sells it", () => {
    expect(seedOffer(SHOPS, "Carrot Seeds", "eng")).toEqual({
      sectionId: "glenn-crop-seeds",
      shop: "Glenn's Goods",
      price: 2,
      currency: "Dough",
      currencyKey: "Dough",
      level: 1,
      limit: 20,
    });
  });

  it("matches names without regard to case or spacing", () => {
    expect(seedOffer(SHOPS, "  wheat seeds ", "eng")?.sectionId).toBe("glenn-crop-seeds");
  });

  it("prefers the standing shelf over a daily rotation", () => {
    expect(seedOffer(SHOPS, "Carrot Seeds", "eng")?.price).toBe(2);
  });

  it("falls back to a rotating shelf when it is the only one", () => {
    const only: DataTable = { title: { eng: "Shops" }, sections: [SHOPS.sections[0]] };
    expect(seedOffer(only, "Carrot Seeds", "eng")).toMatchObject({ sectionId: "glenn-crop-seeds-daily", price: 3 });
  });

  it("names a shop once when its daily shelf repeats an offer that is always in stock", () => {
    const shelves: DataTable = {
      title: { eng: "Shops" },
      sections: [
        shopSection("glenn-crop-seeds-daily", "Glenn's Goods: Crop seeds (daily picks)", [seedRow("Tomato Seeds"), seedRow("Rice Seeds")]),
        shopSection("glenn-crop-seeds", "Glenn's Goods: Crop seeds", [seedRow("Tomato Seeds")]),
        shopSection("glenn-offers", "Glenn's Goods: Offers", [seedRow("Rice Seeds")]),
      ],
    };
    const shown = (seed: string) =>
      seedListings(shelves, seed, "eng").map((listing) => [listing.offer.sectionId, listing.rotating]);
    expect(shown("Tomato Seeds")).toEqual([["glenn-crop-seeds", false]]);
    expect(shown("Rice Seeds")).toEqual([["glenn-crop-seeds-daily", true]]);
  });

  it("lists every shelf that sells the seed on other terms, the standing one first", () => {
    const listings = seedListings(SHOPS, "Carrot Seeds", "eng");
    expect(listings.map((listing) => [listing.offer.sectionId, listing.rotating])).toEqual([
      ["glenn-crop-seeds", false],
      ["glenn-crop-seeds-daily", true],
    ]);
  });

  it("leaves level and limit out when the row has none", () => {
    const bare: DataTable = {
      title: { eng: "Shops" },
      sections: [shopSection("glenn-crop-seeds", "Glenn's Goods: Crop seeds", [seedRow("Corn Seeds", 2, {})])],
    };
    expect(seedOffer(bare, "Corn Seeds", "eng")).toEqual({
      sectionId: "glenn-crop-seeds",
      shop: "Glenn's Goods",
      price: 2,
      currency: "Dough",
      currencyKey: "Dough",
    });
  });

  it("returns null for a seed no shop sells and for a missing table", () => {
    expect(seedOffer(SHOPS, "Moon Seeds", "eng")).toBeNull();
    expect(seedOffer(null, "Carrot Seeds", "eng")).toBeNull();
    expect(seedOffer(SHOPS, "", "eng")).toBeNull();
  });
});

describe("crop grade rows", () => {
  const columns = ["item", "grade", "rank", "sell", "market_low", "market_high", "plant"].map((key) => ({
    key,
    type: "text" as const,
    label: { eng: key },
  }));
  const grade = (name: string, sell: number) => ({ item: [{ ref: `forage.${name}`, name: { eng: name } }], sell });
  const table: DataTable = {
    title: { eng: "Crop grades" },
    sections: [{ id: "wheat", title: { eng: "Wheat" }, columns, rows: [grade("a", 6), grade("b", 12), grade("c", 25)] }],
  };
  const own: DataMention = {
    key: "crop-grades",
    title: { eng: "Crop grades" },
    section: { id: "wheat", title: { eng: "Wheat" }, columns },
    rows: [grade("b", 12)],
  };

  it("swaps the single row for every grade and keeps the grade, market and plant columns", () => {
    const full = gradeMention(own, table);
    expect(full.rows).toHaveLength(3);
    expect(full.section.columns.map((column) => column.key)).toEqual([
      "item",
      "grade",
      "rank",
      "sell",
      "market_low",
      "market_high",
      "plant",
    ]);
  });

  it("keeps the mention when the crop has no full section", () => {
    const unmatched = { ...own, section: { ...own.section, id: "tomato" } };
    expect(gradeMention(unmatched, table)).toBe(unmatched);
    expect(gradeMention(own, null)).toBe(own);
  });

  it("does not touch other tables", () => {
    const other = { ...own, key: "greenmarket-crops" };
    expect(gradeMention(other, table)).toBe(other);
  });
});
