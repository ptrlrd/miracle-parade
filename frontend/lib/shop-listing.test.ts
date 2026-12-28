import { describe, expect, it } from "vitest";
import type { DataMention, DataTable } from "@/lib/data-tables";
import { cheapestDough, doughPrices, listingsFromMentions, listingsFromTable, purchaseTerms } from "./shop-listing";

const ID = "furniture.2449";
const DOUGH = { eng: "Dough", jpn: "ドウ" };
const FOOTPRINT = { eng: "Footprint" };

function row(price: number, currency: Record<string, string>, qty?: number, ref = ID) {
  return { item: [{ ref, name: { eng: "Starry Wallpaper" }, ...(qty ? { qty } : {}) }], price, currency };
}

function mention(sectionId: string, shop: string, rows: ReturnType<typeof row>[]): DataMention {
  return {
    key: "shops",
    title: { eng: "Shops" },
    section: { id: sectionId, title: { eng: `${shop}: Stock` }, columns: [] },
    rows,
  };
}

describe("shop listings from an entry's mentions", () => {
  it("lists a Dough shop at the same price as the list price", () => {
    const found = listingsFromMentions(ID, [mention("glenn-walls", "Glenn's Goods", [row(1090, DOUGH)])], "eng");
    expect(found).toEqual([
      {
        shop: "Glenn's Goods",
        sectionId: "glenn-walls",
        price: 1090,
        currency: "Dough",
        currencyKey: "Dough",
        temporary: false,
      },
    ]);
  });

  it("reports the price the shop charges when it differs from any list price", () => {
    const found = listingsFromMentions(ID, [mention("glenn-paths", "Glenn's Goods", [row(1000, DOUGH)])], "eng");
    expect(found.map((listing) => listing.price)).toEqual([1000]);
  });

  it("keeps a listing in another currency apart from Dough", () => {
    const found = listingsFromMentions(ID, [mention("loomix-trendy-picks", "Loomix Mart", [row(600, FOOTPRINT)])], "eng");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ shop: "Loomix Mart", price: 600, currency: "Footprints" });
    expect(cheapestDough(found)).toBeNull();
  });

  it("gives one line per shop and currency, Dough first, and picks the cheapest in the cheapest Dough shop", () => {
    const found = listingsFromMentions(
      ID,
      [
        mention("loomix-trendy-picks", "Loomix Mart", [row(600, FOOTPRINT)]),
        mention("glenn-walls", "Glenn's Goods", [row(1090, DOUGH)]),
        mention("prize-kiosk-84", "Galactic Bazaar Prize Kiosk", [row(900, DOUGH), row(800, DOUGH)]),
      ],
      "eng",
    );
    expect(found.map((listing) => `${listing.shop}|${listing.currency}|${listing.price}`)).toEqual([
      "Galactic Bazaar Prize Kiosk|Dough|800",
      "Glenn's Goods|Dough|1090",
      "Loomix Mart|Footprints|600",
    ]);
    expect(cheapestDough(found)).toBe(800);
  });

  it("marks a temporary offer and prefers the regular listing of the same shop", () => {
    const onlyOffer = listingsFromMentions(ID, [mention("glenn-offers", "Glenn's Goods", [row(240, DOUGH)])], "eng");
    expect(onlyOffer[0].temporary).toBe(true);
    const both = listingsFromMentions(
      ID,
      [
        mention("glenn-offers", "Glenn's Goods", [row(240, DOUGH)]),
        mention("glenn-furniture", "Glenn's Goods", [row(480, DOUGH)]),
      ],
      "eng",
    );
    expect(both).toHaveLength(1);
    expect(both[0]).toMatchObject({ price: 480, temporary: false });
  });

  it("marks an event tab listing as limited time and still prefers a permanent one", () => {
    const eventOnly = listingsFromMentions(
      ID,
      [mention("loomix-event-starry-surprise", "Loomix Mart", [row(600, FOOTPRINT)])],
      "eng",
    );
    expect(eventOnly).toHaveLength(1);
    expect(eventOnly[0]).toMatchObject({ price: 600, temporary: true });
    const both = listingsFromMentions(
      ID,
      [
        mention("loomix-event-starry-surprise", "Loomix Mart", [row(600, FOOTPRINT)]),
        mention("loomix-trendy-picks", "Loomix Mart", [row(900, FOOTPRINT)]),
      ],
      "eng",
    );
    expect(both[0]).toMatchObject({ price: 900, temporary: false });
  });

  it("does not mark an ordinary tab as limited time", () => {
    const found = listingsFromMentions(ID, [mention("loomix-stellar-paths", "Loomix Mart", [row(2000, FOOTPRINT)])], "eng");
    expect(found[0].temporary).toBe(false);
  });

  it("has no listing when no shop sells the entry", () => {
    expect(listingsFromMentions(ID, [], "eng")).toEqual([]);
    const other = { ...mention("x", "Other", []), key: "furniture-sets" };
    expect(listingsFromMentions(ID, [other], "eng")).toEqual([]);
    expect(cheapestDough([])).toBeNull();
    expect(cheapestDough(undefined)).toBeNull();
  });

  it("divides a bundle price by its quantity and ignores rows of other items", () => {
    const found = listingsFromMentions(
      ID,
      [mention("glenn-supplies", "Glenn's Goods", [row(500, DOUGH, 5), row(10, DOUGH, undefined, "furniture.1")])],
      "eng",
    );
    expect(found.map((listing) => listing.price)).toEqual([100]);
  });
});

describe("shop listings from the shops table", () => {
  const table: DataTable = {
    title: { eng: "Shops" },
    sections: [
      {
        id: "glenn-walls",
        title: { eng: "Glenn's Goods: Walls" },
        columns: [],
        rows: [row(1090, DOUGH), row(700, DOUGH, undefined, "furniture.7")],
      },
      { id: "loomix-trendy-picks", title: { eng: "Loomix Mart: Trendy Picks" }, columns: [], rows: [row(600, FOOTPRINT)] },
      {
        id: "loomix-event",
        title: { eng: "Loomix Mart: Event" },
        columns: [],
        rows: [row(50, FOOTPRINT, undefined, "furniture.9")],
      },
    ],
  };

  it("groups listings by entry", () => {
    const found = listingsFromTable(table, "eng");
    expect(found.get(ID)?.map((listing) => listing.currency)).toEqual(["Dough", "Footprints"]);
    expect(found.get("furniture.9")).toHaveLength(1);
  });

  it("keeps only Dough prices for sorting and totals", () => {
    const prices = doughPrices(table, "eng");
    expect(prices.get(ID)).toBe(1090);
    expect(prices.get("furniture.7")).toBe(700);
    expect(prices.has("furniture.9")).toBe(false);
    expect(doughPrices(null, "eng").size).toBe(0);
  });
});

describe("purchase terms", () => {
  it("carries the shop level and purchase limit from the row", () => {
    const withTerms = { ...row(350, DOUGH), level: 3, limit: 5 };
    const found = listingsFromMentions(ID, [mention("glenn-tops", "Glenn's Goods", [withTerms])], "eng");
    expect(found[0]).toMatchObject({ level: 3, limit: 5 });
  });

  it("leaves them out when the row has none", () => {
    const found = listingsFromMentions(ID, [mention("glenn-tops", "Glenn's Goods", [row(350, DOUGH)])], "eng");
    expect(found[0]).not.toHaveProperty("level");
    expect(found[0]).not.toHaveProperty("limit");
  });

  it("states only terms that say something", () => {
    expect(purchaseTerms({ level: 1, limit: 1 })).toEqual({});
    expect(purchaseTerms({ level: 3, limit: 20 })).toEqual({ level: 3, limit: 20 });
    expect(purchaseTerms({})).toEqual({});
  });
});
