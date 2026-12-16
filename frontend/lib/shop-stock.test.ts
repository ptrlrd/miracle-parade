import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { shelfTitle, shopShelves } from "./shop-stock";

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
