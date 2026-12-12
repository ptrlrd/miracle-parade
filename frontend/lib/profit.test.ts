import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  EMPTY_SALE,
  MAX_SALE_QTY,
  addToSale,
  bestSellers,
  buildSellables,
  clampMarket,
  decodeSale,
  dishPrices,
  encodeSale,
  matchNames,
  parseStarPrices,
  prepareNames,
  readSale,
  removeFromSale,
  sellCatalogOf,
  setSaleQty,
  setSaleStars,
  summarizeSale,
  unitPrice,
  writeSale,
  type Sale,
  type Sellable,
} from "./profit";
import type { Critter, Crop, Forage, Furniture, Recipe } from "@/types/game-data";

const base = { description: {}, visibility: "public" as const };

const KOI: Critter = {
  ...base,
  id: "critter.41001",
  slug: "calico-koi",
  kind: "critter",
  catalogNo: 1,
  name: { eng: "Calico Koi", fra: "Koï calico" },
  icon: "https://cdn.example/koi.webp",
  category: "fish",
  rarity: { value: 2 },
  sellPrice: { value: 35 },
  spawn: [],
  extra: [{ label: { eng: "Sell price by stars" }, value: { eng: "★ 35 · ★★ 39 · ★★★ 1,045" } }],
};

const TOMATO: Crop = {
  ...base,
  id: "crop.30220",
  slug: "tomato",
  kind: "crop",
  catalogNo: 2,
  name: { eng: "Tomato" },
  seasons: [],
  growthDays: { value: null },
  regrows: { value: null },
  seedPrice: { value: null },
  sellPrice: { value: 25 },
  extra: [{ label: { eng: "Greenmarket price range" }, value: { eng: "12–50 Dough" } }],
};

const BLUEBERRY: Crop = { ...TOMATO, id: "crop.120208", slug: "blueberry", name: { eng: "Blueberry" }, extra: [] };

function forage(id: string, name: string, price: number | null, extra: Forage["extra"] = []): Forage {
  return {
    ...base,
    id: `forage.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "forage",
    catalogNo: Number(id),
    name: { eng: name },
    locations: [],
    sellPrice: { value: price },
    extra,
  };
}

const WHEAT = forage("30215", "Wheat", 12, [
  { label: { eng: "Crop" }, value: { eng: "Wheat" } },
  { label: { eng: "Greenmarket price range" }, value: { eng: "6–24 Dough" } },
]);
const STONE = forage("30128", "Stone", 3);
const MYSTERY = forage("30999", "Mystery Pebble", null);

const BENCH: Furniture = {
  ...base,
  id: "furniture.1101",
  slug: "diy-bench",
  kind: "furniture",
  catalogNo: 1,
  name: { eng: "DIY Bench" },
  setTheme: { value: null },
  category: "other",
  size: { value: null },
  sellPrice: { value: 12 },
};

function recipe(id: string, name: string, patch: Partial<Recipe> = {}): Recipe {
  return {
    ...base,
    id: `recipe.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "recipe",
    catalogNo: Number(id),
    name: { eng: name },
    outputQty: 1,
    materials: [],
    unlock: { value: null },
    ...patch,
  };
}

const TEA = recipe("2010024", "Fruit Tea");
const SOUP = recipe("2010027", "Fish Soup");
const OLD_SOUP = recipe("2010028", "Placeholder Soup");
const FEAST = recipe("2040020", "Miracle Feast Stew");
const UNPRICED_DISH = recipe("2019999", "Burnt Mess");
const BENCH_CARD = recipe("111101", "Inspo Card: DIY Bench", {
  output: { kind: "furniture", id: BENCH.id },
  materials: [{ item: { kind: "forage", id: STONE.id }, qty: 5 }],
});

const COOKING: DataTable = {
  title: { eng: "Cooking" },
  sections: [
    {
      id: "dishes",
      title: { eng: "All dishes" },
      columns: [],
      rows: [
        { dish: [{ ref: TEA.id, name: TEA.name }], priceLow: 4, priceHigh: 30 },
        { dish: [{ ref: SOUP.id, name: SOUP.name }], priceLow: 28 },
        { dish: [{ ref: OLD_SOUP.id, name: OLD_SOUP.name }], price: 10 },
        { dish: [{ ref: FEAST.id, name: FEAST.name }], priceLow: 200, priceHigh: 200 },
      ],
    },
    {
      id: "miracle-feasts",
      title: { eng: "Miracle Feasts" },
      columns: [],
      rows: [{ feast: [{ ref: FEAST.id, name: FEAST.name }], price: 200 }],
    },
  ],
};

const items = buildSellables({
  critters: [KOI],
  crops: [TOMATO, BLUEBERRY],
  forage: [WHEAT, STONE, MYSTERY],
  furniture: [BENCH],
  recipes: [TEA, SOUP, OLD_SOUP, FEAST, UNPRICED_DISH, BENCH_CARD],
  cooking: COOKING,
  locale: "eng",
});
const catalog = sellCatalogOf(items);
const item = (key: string): Sellable => catalog.get(key)!;
const sale = (lines: Sale["lines"], market = 100): Sale => ({ lines, market });

describe("reading sell prices", () => {
  it("reads one price per star grade", () => {
    expect(parseStarPrices("★ 35 · ★★ 39 · ★★★ 45")).toEqual([35, 39, 45]);
    expect(parseStarPrices("★ 1,200")).toEqual([1200]);
    expect(parseStarPrices("★★ 39")).toEqual([]);
    expect(parseStarPrices("")).toEqual([]);
  });

  it("takes dish prices from the cooking table", () => {
    expect(dishPrices(COOKING)).toEqual(
      new Map([
        [FEAST.id, { low: 200, high: 200, fixed: true }],
        [TEA.id, { low: 4, high: 30, fixed: false }],
        [SOUP.id, { low: 28, fixed: false }],
      ]),
    );
    expect(dishPrices(null).size).toBe(0);
  });

  it("lists everything that can be sold with its category", () => {
    expect(item("41001")).toEqual({
      key: "41001",
      name: "Calico Koi",
      kind: "critter",
      category: "fish",
      href: "/gallery/calico-koi",
      icon: "https://cdn.example/koi.webp",
      price: 35,
      starPrices: [35, 39, 1045],
    });
    expect(item("30220")).toMatchObject({ category: "crop", price: 25, market: true });
    expect(item("120208").market).toBeUndefined();
    expect(item("30215")).toMatchObject({ category: "crop", kind: "forage", market: true });
    expect(item("30128")).toMatchObject({ category: "forage", price: 3 });
    expect(item("2010024")).toMatchObject({ category: "dish", range: { low: 4, high: 30 } });
    expect(item("2010024").price).toBeUndefined();
    expect(item("2010027").range).toEqual({ low: 28 });
    expect(item("2040020")).toMatchObject({ price: 200 });
    expect(item("2040020").range).toBeUndefined();
    expect(item("1101")).toMatchObject({ category: "furniture", price: 12 });
    expect(catalog.has("111101")).toBe(false);
  });

  it("keeps a missing price missing instead of zero", () => {
    expect("price" in item("30999")).toBe(false);
    expect("price" in item("2019999")).toBe(false);
    expect("price" in item("2010028") || "range" in item("2010028")).toBe(false);
  });

  it("names items in the visitor's language", () => {
    const french = buildSellables({
      critters: [KOI],
      crops: [],
      forage: [],
      furniture: [],
      recipes: [],
      cooking: null,
      locale: "fra",
    });
    expect(french[0].name).toBe("Koï calico");
  });
});

describe("pricing a sale", () => {
  it("applies the Greenmarket rate to crops with a market price only", () => {
    expect(unitPrice(item("30220"), 1, 200)).toBe(50);
    expect(unitPrice(item("30220"), 1, 50)).toBe(13);
    expect(unitPrice(item("120208"), 1, 200)).toBe(25);
    expect(unitPrice(item("30128"), 1, 200)).toBe(3);
    expect(unitPrice(item("41001"), 3, 200)).toBe(1045);
    expect(unitPrice(item("30999"), 1, 100)).toBeUndefined();
  });

  it("keeps the rate between half and double", () => {
    expect(clampMarket(10)).toBe(50);
    expect(clampMarket(999)).toBe(200);
    expect(clampMarket(Number.NaN)).toBe(100);
    expect(clampMarket(132.4)).toBe(132);
  });

  it("totals each line and the whole sale", () => {
    const summary = summarizeSale(
      sale(
        [
          { key: "41001", qty: 2, stars: 2 },
          { key: "30220", qty: 10, stars: 1 },
          { key: "30128", qty: 4, stars: 1 },
        ],
        150,
      ),
      catalog,
    );
    expect(summary.rows.map((row) => [row.unit, row.total])).toEqual([
      [39, 78],
      [38, 380],
      [3, 12],
    ]);
    expect(summary.total).toBe(470);
    expect(summary.pieces).toBe(16);
    expect(summary.unknownPieces).toBe(0);
    expect(summary.marketLines).toBe(1);
  });

  it("reports items with no price as unknown and leaves them out of the total", () => {
    const summary = summarizeSale(
      sale([
        { key: "30999", qty: 3, stars: 1 },
        { key: "30128", qty: 1, stars: 1 },
        { key: "gone", qty: 5, stars: 1 },
      ]),
      catalog,
    );
    expect(summary.total).toBe(3);
    expect(summary.unknownPieces).toBe(3);
    expect(summary.rows).toHaveLength(2);
    expect(summary.rows[0].total).toBeUndefined();
    expect(summary.rows[0].unit).toBeUndefined();
  });

  it("counts dishes as the range their ingredients give", () => {
    const summary = summarizeSale(
      sale([
        { key: "2010024", qty: 2, stars: 1 },
        { key: "30128", qty: 1, stars: 1 },
      ]),
      catalog,
    );
    expect(summary.total).toBe(3);
    expect(summary.range).toEqual({ low: 8, high: 60 });
    expect(summary.rangePieces).toBe(2);
    expect(summary.unknownPieces).toBe(0);
    expect(summary.rows[0]).toMatchObject({ range: { low: 8, high: 60 } });
    expect(summary.rows[0].total).toBeUndefined();
    const open = summarizeSale(
      sale([
        { key: "2010024", qty: 1, stars: 1 },
        { key: "2010027", qty: 3, stars: 1 },
      ]),
      catalog,
    );
    expect(open.range).toEqual({ low: 88 });
  });
});

describe("editing a sale", () => {
  it("adds, counts up, changes stars and removes", () => {
    let current = addToSale(EMPTY_SALE, "41001");
    current = addToSale(current, "41001", 4);
    current = addToSale(current, "30128");
    expect(current.lines).toEqual([
      { key: "41001", qty: 5, stars: 1 },
      { key: "30128", qty: 1, stars: 1 },
    ]);
    current = setSaleStars(current, "41001", 3);
    current = setSaleQty(current, "30128", 0);
    expect(current.lines[0].stars).toBe(3);
    expect(current.lines[1].qty).toBe(1);
    expect(setSaleQty(current, "30128", 10 ** 9).lines[1].qty).toBe(MAX_SALE_QTY);
    expect(removeFromSale(current, "41001").lines).toEqual([{ key: "30128", qty: 1, stars: 1 }]);
    expect(EMPTY_SALE.lines).toEqual([]);
  });
});

describe("sharing a sale by link", () => {
  const lines: Sale["lines"] = [
    { key: "41001", qty: 3, stars: 2 },
    { key: "30220", qty: 10, stars: 1 },
  ];

  it("round-trips through the address", () => {
    expect(encodeSale(lines)).toBe("41001.3.2_30220.10");
    expect(decodeSale(encodeSale(lines), catalog)).toEqual(lines);
    const params = new URLSearchParams();
    writeSale(params, sale(lines, 150));
    expect(params.toString()).toBe("sell=41001.3.2_30220.10&market=150");
    expect(readSale(params, catalog)).toEqual(sale(lines, 150));
  });

  it("leaves the address clean for an empty sale at the base rate", () => {
    const params = new URLSearchParams("sell=41001.1&market=120&q=kept");
    writeSale(params, EMPTY_SALE);
    expect(params.toString()).toBe("q=kept");
    expect(readSale(params, catalog)).toEqual(EMPTY_SALE);
  });

  it("drops what it cannot read", () => {
    expect(decodeSale("nope.2_41001.2.3_41001.9_30220.0_30128.2.3_junk_30999", catalog)).toEqual([
      { key: "41001", qty: 2, stars: 3 },
      { key: "30220", qty: 1, stars: 1 },
      { key: "30128", qty: 2, stars: 1 },
    ]);
    expect(decodeSale(null, catalog)).toEqual([]);
    expect(readSale(new URLSearchParams("market=900"), catalog).market).toBe(200);
    expect(readSale(new URLSearchParams("market=abc"), catalog).market).toBe(100);
  });
});

describe("finding things to sell", () => {
  it("ranks the best sellers in each category by base price", () => {
    const top = bestSellers(items, 1);
    expect(top.map((group) => [group.category, group.items[0].name])).toEqual([
      ["fish", "Calico Koi"],
      ["crop", "Blueberry"],
      ["forage", "Stone"],
      ["dish", "Miracle Feast Stew"],
      ["furniture", "DIY Bench"],
    ]);
    const forageTop = bestSellers(items, 5).find((group) => group.category === "forage")!;
    expect(forageTop.items.map((each) => each.name)).toEqual(["Stone"]);
  });

  it("matches names by every typed word, best match first", () => {
    const index = prepareNames(items);
    expect(matchNames(index, "").length).toBe(items.length);
    expect(matchNames(index, "KOI").map((each) => each.name)).toEqual(["Calico Koi"]);
    expect(matchNames(index, "feast mir").map((each) => each.name)).toEqual(["Miracle Feast Stew"]);
    expect(matchNames(index, "t").map((each) => each.name).slice(0, 1)).toEqual(["Tomato"]);
    expect(matchNames(index, "", (each) => each.category === "crop").map((each) => each.name)).toEqual([
      "Tomato",
      "Blueberry",
      "Wheat",
    ]);
    expect(matchNames(index, "zzz")).toEqual([]);
  });
});
