import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

import type { DataTable } from "@/lib/data-tables";
import type { ShopListing } from "@/lib/shop-listing";
import type { Furniture } from "@/types/game-data";
import { setCost, fromSameSource, similarFurniture, sketchFurniture, wayToGet, type FurnitureSketch } from "./furniture-index";

const listing = (price: number, more: Partial<ShopListing> = {}): ShopListing => ({
  shop: "Glenn's Goods",
  sectionId: "glenn-furniture",
  price,
  currency: "Dough",
  currencyKey: "Dough",
  temporary: false,
  ...more,
});
const piece = (more: Partial<Furniture> = {}) =>
  ({ id: "furniture.1", kind: "furniture", catalogNo: 1, name: { eng: "Chair" }, size: { value: { w: 1, h: 2 } }, setTheme: { value: null }, ...more }) as Furniture;
const card = { kind: "recipe" as const, id: "recipe.1" };

describe("how to get a piece", () => {
  it("prefers the regular shop price over a half-price offer and over crafting", () => {
    const offer = listing(200, { temporary: true, sectionId: "glenn-offers" });
    expect(wayToGet(piece({ recipe: card }), [offer, listing(400)], "eng")).toEqual({
      type: "price",
      amount: 400,
      currency: "Dough",
      currencyKey: "Dough",
      dough: true,
    });
  });

  it("never uses the price of an offer or of the Neighbor Wardrobe", () => {
    const offers = [listing(200, { temporary: true }), listing(90, { sectionId: "wardrobe" })];
    expect(wayToGet(piece({ recipe: card }), offers, "eng")).toEqual({ type: "craft" });
  });

  it("falls back to a short source name, then to nothing", () => {
    const extra = [{ label: { eng: "Obtained from" }, value: { eng: "Hexia Surprise Chest (Chance); Glenn's Goods" } }];
    expect(wayToGet(piece({ extra }), [], "eng")).toEqual({ type: "source", label: "Hexia Surprise Chest", labelKey: "Hexia Surprise Chest" });
    const known = [{ label: { eng: "Obtained from" }, value: { eng: "Harpeno's Special Activity (Chance)", deu: "Bei besonderen Spielweisen" } }];
    expect(wayToGet(piece({ extra: known }), [], "deu")).toEqual({
      type: "source",
      label: "Bei besonderen Spielweisen",
      labelKey: "Harpeno's Special Activity",
      short: { key: "activity", neighbor: "Harpeno" },
    });
    expect(wayToGet(piece(), [], "eng")).toBeNull();
  });

  it("reads the price from the shop table for the right piece", () => {
    const shops = {
      title: {},
      sections: [
        {
          id: "glenn-furniture",
          title: { eng: "Glenn's Goods: Furniture" },
          columns: [],
          rows: [{ item: [{ ref: "furniture.1", name: { eng: "Chair" } }], price: 260, currency: { eng: "Dough" } }],
        },
      ],
    } as DataTable;
    const [sold, other] = sketchFurniture([piece(), piece({ id: "furniture.2" })], shops, "eng");
    expect(sold).toMatchObject({ size: "1 × 2", way: { type: "price", amount: 260 } });
    expect(other.way).toBeNull();
  });
});

describe("similar furniture", () => {
  const sketch = (no: number, more: Partial<FurnitureSketch> = {}): FurnitureSketch => ({
    id: `f.${no}`,
    no,
    leaf: "furniture:chair",
    sub: "furniture:seating",
    size: "1 × 1",
    colors: ["color:yellow"],
    materials: ["material:wood"],
    way: null,
    source: null,
    details: null,
    set: null,
    ...more,
  });
  const index = (list: FurnitureSketch[]) => new Map(list.map((each) => [each.id, each]));
  const order = (list: FurnitureSketch[]) => similarFurniture(index(list), "f.50")?.others.map((each) => each.no);

  it("puts size before material, material before colors, and colors before the nearest number", () => {
    expect(
      order([
        sketch(50),
        sketch(51, { size: "2 × 1" }),
        sketch(52, { colors: ["color:red"] }),
        sketch(53, { colors: ["color:red", "color:yellow"] }),
        sketch(54, { materials: ["material:metal"] }),
        sketch(90),
        sketch(48),
      ]),
    ).toEqual([48, 90, 53, 52, 54, 51]);
  });

  it("widens to the broader type when fewer than three others share the exact type", () => {
    const few = [sketch(50), sketch(1), sketch(2), sketch(3, { leaf: "furniture:stool" })];
    const found = similarFurniture(index(few), "f.50");
    expect(found).toMatchObject({ type: "furniture:seating", total: 4 });
    expect(found?.others).toHaveLength(3);
  });

  it("gives nothing when too few pieces are alike or the piece is unknown", () => {
    expect(similarFurniture(index([sketch(50), sketch(1), sketch(2)]), "f.50")).toBeNull();
    expect(similarFurniture(index([sketch(1), sketch(2), sketch(3), sketch(4)]), "f.50")).toBeNull();
    const untyped = [1, 2, 3, 50].map((no) => sketch(no, { leaf: null, sub: null }));
    expect(similarFurniture(index(untyped), "f.50")).toBeNull();
  });
});

describe("set cost", () => {
  it("keeps sold, crafted and other pieces apart and adds each currency on its own", () => {
    const price = (amount: number, currency: string) => ({ type: "price" as const, amount, currency, currencyKey: currency, dough: currency === "Dough" });
    const ways = [price(300, "Dough"), price(50, "Dough"), price(7, "Footprint"), { type: "craft" as const }, null];
    expect(setCost(ways)).toEqual({
      count: 5,
      prices: [{ currency: "Dough", amount: 350 }, { currency: "Footprint", amount: 7 }],
      sold: 3,
      crafted: 1,
      other: 1,
      sources: [""],
    });
  });

  it("lists each source of the other pieces once", () => {
    const from = (label: string) => ({ type: "source" as const, label, labelKey: label });
    expect(setCost([from("Starsea Call"), { type: "craft" }, from("Starsea Call")]).sources).toEqual(["Starsea Call"]);
    expect(setCost([from("Starsea Call"), from("Omnidex Reward"), null]).sources).toHaveLength(3);
  });
});

describe("pieces from the same source", () => {
  const from = (no: number, source: string | null, set: string | null = null) =>
    [`f.${no}`, { id: `f.${no}`, no, source, set } as FurnitureSketch] as const;
  const chest = "Hexia Starsea Voyage Surprise Chest";

  it("lists the others in catalog order and leaves out the piece's own set", () => {
    const sketches = new Map([from(3, chest), from(1, chest), from(2, chest, "Farm"), from(4, "Memo Task Reward")]);
    expect(fromSameSource(sketches, "f.1", ["f.1", "f.2"])).toMatchObject({ others: [{ id: "f.3" }], wholeSet: false });
  });

  it("lists only the pieces of a described box, not every piece with its label", () => {
    const boxed = (no: number, details: string | null) => {
      const [id, sketch] = from(no, "Neighbor Minigames on Islets");
      return [id, { ...sketch, details }] as const;
    };
    const text = "It's one of 3 pieces in the box.";
    const sketches = new Map([boxed(1, text), boxed(2, text), boxed(3, text), boxed(4, null)]);
    expect(fromSameSource(sketches, "f.1", [])?.others.map((each) => each.id)).toEqual(["f.2", "f.3"]);
    expect(fromSameSource(sketches, "f.4", [])).toBeNull();
    const memos = new Map([boxed(1, "Mobai gives you one."), boxed(2, "Glenn gives you one."), boxed(3, null)]);
    expect(fromSameSource(memos, "f.1", [])?.others.map((each) => each.id)).toEqual(["f.2", "f.3"]);
  });

  it("says the whole set comes from there when nothing else does", () => {
    const sketches = new Map([from(1, chest), from(2, chest), from(3, "Memo Task Reward")]);
    expect(fromSameSource(sketches, "f.1", ["f.1", "f.2"])).toMatchObject({ others: [], wholeSet: true });
    expect(fromSameSource(sketches, "f.1", ["f.1", "f.2", "f.3"])?.wholeSet).toBe(false);
  });

  it("has nothing to say about shops and plain crafting", () => {
    const shop = piece({ sources: { value: [{ type: "shop", label: { eng: "Glenn's Goods" } }] } } as Partial<Furniture>);
    const chestPiece = piece({ id: "furniture.2", sources: { value: [{ type: "chest", label: { eng: `${chest} (Chance)` } }] } } as Partial<Furniture>);
    const [sold, found] = sketchFurniture([shop, chestPiece], null, "eng");
    expect([sold.source, found.source]).toEqual([null, chest]);
  });
});
