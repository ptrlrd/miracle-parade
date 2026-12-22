import { describe, expect, it } from "vitest";
import { prepareIndex, type IndexEntry } from "./search-index";
import { TRADE_PATH, checkTrade, knownTradeCode, ownCount, pickItems, type TradeDraft } from "./trade";

const DRAFT: TradeDraft = {
  item: "furniture.moon-lamp",
  quantity: "2",
  price: "300",
  server: "europe",
  starCode: "eur-abcd1234",
  note: " evenings  only ",
};

describe("checking a trade listing", () => {
  it("accepts a full listing and tidies it", () => {
    expect(checkTrade("sell", DRAFT)).toEqual({
      ok: true,
      listing: {
        kind: "sell",
        item: "furniture.moon-lamp",
        quantity: 2,
        price: 300,
        server: "europe",
        starCode: "EUR-ABCD1234",
        note: "evenings only",
      },
    });
    expect(checkTrade("wanted", { ...DRAFT, price: " " })).toMatchObject({
      ok: true,
      listing: { kind: "wanted", price: null },
    });
  });

  it("names the field that is wrong", () => {
    expect(checkTrade("sell", { ...DRAFT, item: "" })).toMatchObject({ field: "item", error: "item" });
    for (const quantity of ["", "0", "1.5", "-2", "10000", "two"]) {
      expect(checkTrade("sell", { ...DRAFT, quantity }), quantity).toMatchObject({ field: "quantity" });
    }
    for (const price of ["0", "12.5", "10000000", "cheap"]) {
      expect(checkTrade("sell", { ...DRAFT, price }), price).toMatchObject({ field: "price", error: "price" });
    }
    expect(checkTrade("sell", { ...DRAFT, server: "" })).toMatchObject({ field: "server", error: "server" });
    expect(checkTrade("sell", { ...DRAFT, starCode: "abc" })).toMatchObject({ field: "starCode", error: "code" });
    expect(checkTrade("sell", { ...DRAFT, note: "see www.example.com" })).toMatchObject({
      field: "note",
      error: "link",
    });
  });
});

describe("picking an item", () => {
  const entry = (id: string, kind: IndexEntry["kind"], name: string, alt?: string): IndexEntry => ({
    id,
    kind,
    slug: id,
    name,
    catalogNo: 1,
    ...(alt ? { alt } : {}),
  });
  const index = prepareIndex([
    entry("a", "furniture", "Moon Lamp"),
    entry("b", "crop", "Moon Melon"),
    entry("c", "neighbor", "Moona"),
    entry("d", "furniture", "Half Moon Rug"),
    entry("e", "item", "ムーンストーン", "Moonstone"),
  ]);

  it("keeps to tradeable kinds and puts starts first", () => {
    expect(pickItems(index, "moon").map((each) => each.id)).toEqual(["a", "b", "e", "d"]);
    expect(pickItems(index, "lamp").map((each) => each.id)).toEqual(["a"]);
  });

  it("leaves out excluded ids before applying the cap", () => {
    expect(pickItems(index, "moon", undefined, 2, ["a"]).map((each) => each.id)).toEqual(["b", "e"]);
  });

  it("returns nothing for an empty search and caps the list", () => {
    expect(pickItems(index, "  ")).toEqual([]);
    expect(pickItems(index, "moon", undefined, 2)).toHaveLength(2);
    expect(pickItems(index, "moon", ["crop"]).map((each) => each.id)).toEqual(["b"]);
  });
});

describe("the Trading tab", () => {
  it("returns people to the tab after signing in", () => {
    expect(TRADE_PATH).toBe("/market?view=trading");
  });

  it("knows a Star Code only when it belongs to the server on the tab", () => {
    expect(knownTradeCode("usa-1234567908", "america")).toBe("USA-1234567908");
    expect(knownTradeCode("USA-1234567908", "europe")).toBe("");
    expect(knownTradeCode("", "america")).toBe("");
    expect(knownTradeCode("not a code", "america")).toBe("");
  });

  it("counts a person's trades per kind", () => {
    const listings = [{ kind: "sell" as const }, { kind: "sell" as const }, { kind: "wanted" as const }];
    expect(ownCount(listings, "sell")).toBe(2);
    expect(ownCount(listings, "wanted")).toBe(1);
    expect(ownCount([], "sell")).toBe(0);
  });
});
