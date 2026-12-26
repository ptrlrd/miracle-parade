import { describe, expect, it } from "vitest";
import type { Entity, FurnitureSet, OutfitSet } from "@/types/game-data";
import { createTranslator } from "use-intl";
import messages from "@/messages/eng.json";
import type { ShopListing } from "@/lib/shop-listing";
import type { DataMention } from "@/lib/data-tables";
import { completeSetPieces, piecesBySource, setPage, setTotals, type SetKind } from "./sets";

function set(kind: SetKind, name: string): FurnitureSet | OutfitSet {
  return {
    id: `${kind}.${name}`,
    slug: name,
    kind,
    catalogNo: 1,
    name: { eng: name },
    description: { eng: "" },
    visibility: "public",
    pieces: [],
  };
}

const listing = (price: number, currencyKey = "Dough", shop = "Glenn's Goods"): ShopListing => ({
  shop,
  sectionId: "s",
  price,
  currency: currencyKey,
  currencyKey,
  temporary: false,
});

describe("setTotals", () => {
  it("totals a fully listed set in one currency", () => {
    const result = setTotals([[listing(300)], [listing(1200)]]);
    expect(result.unsold).toBe(0);
    expect(result.totals).toEqual([{ currency: "Dough", currencyKey: "Dough", total: 1500, covered: 2 }]);
  });

  it("totals only the listed pieces when some are not sold", () => {
    const result = setTotals([[listing(300)], [], [listing(900)], []]);
    expect(result.unsold).toBe(2);
    expect(result.totals).toEqual([{ currency: "Dough", currencyKey: "Dough", total: 1200, covered: 2 }]);
  });

  it("gives no total when no piece is sold", () => {
    expect(setTotals([[], []])).toEqual({ totals: [], unsold: 2 });
    expect(setTotals([])).toEqual({ totals: [], unsold: 0 });
  });

  it("keeps currencies apart, Dough first, and uses the cheapest listing per currency", () => {
    const result = setTotals([
      [listing(600, "Footprint"), listing(500), listing(450, "Dough", "Other")],
      [listing(400, "Footprint")],
    ]);
    expect(result.totals.map((entry) => [entry.currencyKey, entry.total, entry.covered])).toEqual([
      ["Dough", 450, 1],
      ["Footprint", 1000, 2],
    ]);
  });
});

describe("piecesBySource", () => {
  const piece = (id: string, source?: string) =>
    ({ id, extra: source ? [{ label: { eng: "Obtained from" }, value: { eng: source } }] : [] }) as unknown as Entity;
  const boxed: DataMention = {
    key: "shops",
    title: { eng: "Shops" },
    section: { id: "box-contents", title: { eng: "Boxes" }, columns: [] },
    rows: [{ box: [{ ref: "item.22009", name: { eng: "Curated Apparel" } }], chance: 7 }],
  };

  it("names the box a piece comes in ahead of the shop that sells the box, most pieces first", () => {
    const found = piecesBySource(
      [piece("clothing.1", "Curio Emporium"), piece("clothing.2", "Loomix Mart"), piece("clothing.3", "Loomix Mart")],
      new Map([["clothing.2", [boxed]], ["clothing.3", [boxed]]]),
    );
    expect(found).toEqual([
      { key: "item.22009", label: { eng: "Curated Apparel" }, count: 2, box: "item.22009" },
      { key: "curio emporium", label: { eng: "Curio Emporium" }, count: 1 },
    ]);
  });

  it("says nothing about a piece whose source is not known", () => {
    expect(piecesBySource([piece("clothing.1")], new Map())).toEqual([]);
  });
});

describe("set and planner wording", () => {
  const t = createTranslator({ locale: "eng", messages: messages as never }) as unknown as (
    key: string,
    values: Record<string, string | number>,
  ) => string;

  it("says how many pieces a partial total covers", () => {
    expect(t("detail.setPartialTotal", { price: "3,200", currency: "Dough", covered: 6 })).toBe(
      "3,200 Dough for 6 pieces sold in shops",
    );
    expect(t("detail.setPartialTotal", { price: "300", currency: "Dough", covered: 1 })).toBe(
      "300 Dough for 1 piece sold in shops",
    );
    expect(t("detail.setUnsold", { count: 4 })).toBe("4 pieces are not sold in shops");
    expect(t("detail.setUnsold", { count: 1 })).toBe("1 piece is not sold in shops");
  });

  it("says nothing is sold instead of a zero price", () => {
    expect(t("planner.noneSold", { count: 3 })).toBe("None of these pieces are sold in shops");
    expect(t("planner.noneSold", { count: 1 })).toBe("This piece is not sold in shops");
  });
});

describe("setPage", () => {
  const sets: Entity[] = [
    set("furniture-set", "Stargazer"),
    set("furniture-set", "Cottage"),
    set("outfit-set", "Clover Stroll"),
  ];

  it("finds the set of the right kind by its English name", () => {
    expect(setPage(sets, "furniture-set", " stargazer ", false)?.slug).toBe("Stargazer");
    expect(setPage(sets, "outfit-set", "Stargazer", false)).toBeUndefined();
  });

  it("falls back to the only set of that kind when the name is the only one asked about", () => {
    expect(setPage(sets, "outfit-set", "Renamed", true)?.slug).toBe("Clover Stroll");
    expect(setPage(sets, "outfit-set", "Renamed", false)).toBeUndefined();
    expect(setPage(sets, "furniture-set", "Renamed", true)).toBeUndefined();
  });
});

describe("completeSetPieces", () => {
  const table = {
    title: { eng: "Furniture Sets" },
    sections: [
      {
        id: "sets",
        title: { eng: "Sets" },
        columns: [],
        rows: [
          {
            set: { eng: "Wildwinds Reedgrass" },
            pieces: [
              { name: { eng: "Chair" }, ref: "furniture.1" },
              { name: { eng: "Wall" }, ref: "furniture.2" },
              { name: { eng: "Unlinked" } },
            ],
          },
        ],
      },
    ],
  };

  it("adds the pieces the table lists and the set record lacks", () => {
    const own = [{ kind: "furniture" as const, id: "furniture.1" }];
    expect(completeSetPieces(own, table, " wildwinds reedgrass ")).toEqual([
      { kind: "furniture", id: "furniture.1" },
      { kind: "furniture", id: "furniture.2" },
    ]);
  });

  it("keeps the own pieces when the set is not in the table", () => {
    const own = [{ kind: "furniture" as const, id: "furniture.1" }];
    expect(completeSetPieces(own, table, "Other")).toEqual(own);
    expect(completeSetPieces(own, null, "Other")).toEqual(own);
    expect(completeSetPieces(own, table, undefined)).toEqual(own);
  });
});
