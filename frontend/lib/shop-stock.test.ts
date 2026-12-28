import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { shelfTitle, shopShelves, stockSummary, shelvesFor } from "./shop-stock";

const section = (id: string) => ({ id, title: { eng: id }, columns: [], rows: [] });
const table: DataTable = {
  title: { eng: "Shops" },
  sections: [section("corner-furniture"), section("fair-prizes"), section("corner-seeds")],
};

describe("shopShelves", () => {
  it("keeps the sections whose id starts with the shop's prefix, in table order", () => {
    const shelves = shopShelves(table, { table: "shops", prefix: "corner-" });
    expect(shelves.map((shelf) => shelf.id)).toEqual(["corner-furniture", "corner-seeds"]);
  });

  it("has nothing to show without a table or without stock", () => {
    expect(shopShelves(null, { table: "shops", prefix: "corner-" })).toEqual([]);
    expect(shopShelves(table, undefined)).toEqual([]);
  });
});

describe("shelfTitle", () => {
  it("drops the shop name in front of the colon", () => {
    expect(shelfTitle("Corner Store: Furniture")).toBe("Furniture");
    expect(shelfTitle("かどのおみせ：家具")).toBe("家具");
  });

  it("leaves a title with no shop name alone", () => {
    expect(shelfTitle("Furniture")).toBe("Furniture");
    expect(shelfTitle("Corner Store:")).toBe("Corner Store:");
  });

  it("writes English shelf names in sentence case", () => {
    expect(shelfTitle("Loomix Mart: Trendy Picks", "eng")).toBe("Trendy picks");
    expect(shelfTitle("Prize Kiosk: Bazaar Style (Instrument & Entertainment)", "eng")).toBe(
      "Bazaar style (instrument and entertainment)",
    );
    expect(shelfTitle("Kiosque : Mobilier & décoration", "fra")).toBe("Mobilier & décoration");
  });
});

describe("stockSummary", () => {
  const priced = (price: number, currency: string) => ({ item: [], price, currency: { eng: currency } });

  it("counts the rows and gives the cheapest and dearest price per currency", () => {
    const sections = [
      { ...section("a"), rows: [priced(20, "Dough"), priced(2700, "Dough"), priced(50, "Footprint")] },
      { ...section("b"), rows: [priced(5, "Dough")] },
    ];
    const summary = stockSummary(sections, "eng");
    expect(summary.count).toBe(4);
    expect(summary.ranges).toEqual([
      { currency: "Dough", currencyKey: "Dough", min: 5, max: 2700 },
      { currency: "Footprints", currencyKey: "Footprint", min: 50, max: 50 },
    ]);
  });

  it("has no ranges for an empty shop", () => {
    expect(stockSummary([], "eng")).toEqual({ count: 0, ranges: [] });
  });
});

describe("shelvesFor", () => {
  const priced = (price: number, currency: string) => ({ item: [], price, currency: { eng: currency } });

  it("keeps only the shelves and rows that take the currency", () => {
    const shelves = [
      { ...section("a"), rows: [priced(20, "Dough"), priced(50, "Footprint")] },
      { ...section("b"), rows: [priced(5, "Dough")] },
    ];
    expect(shelvesFor(shelves, "Footprint").map((shelf) => [shelf.id, shelf.rows.length])).toEqual([["a", 1]]);
  });
});
