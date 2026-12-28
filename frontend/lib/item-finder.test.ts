import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  buildFinderIndex,
  finderStarter,
  ingredientGroups,
  mostUsedMaterials,
  orderedFacts,
  prepareFinder,
  requestSubjects,
  searchFinder,
  type FinderItem,
} from "./item-finder";
import type { Entity, Forage, Furniture, Neighbor, Recipe } from "@/types/game-data";

const base = { description: {}, visibility: "public" as const };

function forage(id: string, name: string, extra: Forage["extra"] = []): Forage {
  return {
    ...base,
    id: `forage.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "forage",
    catalogNo: Number(id),
    name: { eng: name },
    locations: [],
    sellPrice: { value: null },
    extra,
  };
}

const TIMBER = forage("1", "Raw Timber", [
  { label: { eng: "Dropped when chopping" }, value: { eng: "Apple Tree 27%" } },
  { label: { eng: "Type" }, value: { eng: "Wood" } },
]);
const BROKEN = forage("2", "Broken Wood");
const APPLE = forage("3", "Apple");
const WHEAT = forage("4", "Wheat");

const BENCH: Furniture = {
  ...base,
  id: "furniture.10",
  slug: "diy-bench",
  kind: "furniture",
  catalogNo: 1,
  name: { eng: "DIY Bench" },
  icon: "https://cdn.example/bench.webp",
  setTheme: { value: null },
  category: "other",
  size: { value: null },
  sellPrice: { value: null },
};

const BENCH_CARD: Recipe = {
  ...base,
  id: "recipe.20",
  slug: "inspo-card-diy-bench",
  kind: "recipe",
  catalogNo: 1,
  name: { eng: "Inspo Card: DIY Bench" },
  output: { kind: "furniture", id: BENCH.id },
  outputQty: 1,
  materials: [
    { item: { kind: "forage", id: BROKEN.id }, qty: 5 },
    { item: { kind: "forage", id: TIMBER.id }, qty: 2 },
  ],
  unlock: { value: null },
  extra: [{ label: { eng: "Obtained from" }, value: { eng: "Memo Task Reward" } }],
};

const PIE: Recipe = {
  ...base,
  id: "recipe.21",
  slug: "fruit-pie",
  kind: "recipe",
  catalogNo: 2,
  name: { eng: "Fruit Pie" },
  outputQty: 1,
  materials: [],
  unlock: { value: null },
  extra: [
    { label: { eng: "Ingredients" }, value: { eng: "Wheat + Fruit / Apple + Wheat" } },
    { label: { eng: "Cooked in" }, value: { eng: "Oven" } },
  ],
};

const TIKA: Neighbor = {
  ...base,
  id: "neighbor.30",
  slug: "tika",
  kind: "neighbor",
  catalogNo: 1,
  name: { eng: "Tika" },
  birthday: { value: null },
  lovedGifts: [{ kind: "forage", id: APPLE.id }],
  likedGifts: [{ kind: "forage", id: TIMBER.id }],
  dislikedGifts: [],
  unlock: { value: null },
  extra: [{ label: { eng: "Also likes" }, value: { eng: "Fruit dishes, Wood" } }],
};

const text = { key: "", type: "text" as const, label: { eng: "" } };
const TIKA_CELL = [{ ref: TIKA.id, name: TIKA.name }];

const tables: Record<string, DataTable> = {
  shops: {
    title: { eng: "Shops" },
    sections: [
      {
        id: "glenn-supplies",
        title: { eng: "Glenn's Goods: Supplies" },
        columns: [],
        rows: [
          {
            item: [{ ref: TIMBER.id, name: TIMBER.name }],
            price: 1200,
            currency: { eng: "Dough" },
            restocks: { eng: "Daily" },
          },
          { item: [{ name: { eng: "Wheat Seeds" } }], price: 2, currency: { eng: "Dough" } },
        ],
      },
    ],
  },
  "neighbor-keepsakes": {
    title: { eng: "Neighbor Keepsakes" },
    sections: [
      {
        id: "keepsakes",
        title: { eng: "Neighbor Keepsakes" },
        columns: [
          { key: "neighbor", type: "items", label: { eng: "Neighbor" } },
          { key: "stage", type: "number", label: { eng: "Stage" } },
          { key: "reward", type: "items", label: { eng: "Reward" } },
        ],
        rows: [
          { neighbor: TIKA_CELL, stage: 2, reward: [{ ref: BENCH.id, name: BENCH.name }] },
          { neighbor: TIKA_CELL, stage: 3, reward: [{ name: { eng: "Dough" }, qty: 200 }] },
        ],
      },
    ],
  },
  "neighbor-homes": {
    title: { eng: "Neighbor homes" },
    sections: [
      {
        id: "furniture",
        title: { eng: "Requested furniture" },
        columns: [
          { key: "neighbor", type: "items", label: { eng: "Neighbor" } },
          { ...text, key: "request" },
          { key: "furniture", type: "items", label: { eng: "Furniture" } },
        ],
        rows: [
          {
            neighbor: TIKA_CELL,
            request: { eng: "Orchard Home" },
            furniture: [{ ref: BENCH.id, name: BENCH.name, qty: 1 }],
          },
        ],
      },
    ],
  },
  "neighbor-requests": {
    title: { eng: "Neighbor requests" },
    sections: [
      {
        id: "all",
        title: { eng: "Requests" },
        columns: [],
        rows: [
          { neighbor: TIKA_CELL, request: { eng: "2 Apples" }, details: { eng: "Apple" } },
          { neighbor: TIKA_CELL, request: { eng: "3 ores" }, category: { eng: "Ore" } },
          { neighbor: TIKA_CELL, request: { eng: "Dance" } },
        ],
      },
    ],
  },
  "flower-breeding": {
    title: { eng: "Flower breeding" },
    sections: [
      {
        id: "pairs",
        title: { eng: "Breeding pairs" },
        columns: [],
        rows: [
          {
            parentA: [{ name: { eng: "White Lily" } }],
            parentB: [{ name: { eng: "Yellow Lily" } }],
            result: [{ name: { eng: "Golden Lily" } }],
          },
        ],
      },
    ],
  },
};

const entities: Entity[] = [TIMBER, BROKEN, APPLE, WHEAT, BENCH, BENCH_CARD, PIE, TIKA];

function build(): Map<string, FinderItem> {
  const index = buildFinderIndex({
    entities,
    tables,
    locale: "eng",
    formatNumber: (value) => value.toLocaleString("en-US"),
  });
  return new Map(index.map((item) => [item.key, item]));
}

describe("building the item finder index", () => {
  const index = build();
  const named = (name: string) => index.get(`name:${name}`)!;

  it("lists items but not neighbors", () => {
    expect(index.has(TIKA.id)).toBe(false);
    expect(index.get(BENCH.id)).toMatchObject({
      name: "DIY Bench",
      kind: "furniture",
      href: "/furniture/diy-bench",
      icon: "https://cdn.example/bench.webp",
      category: "other",
    });
  });

  it("links a crafted item to its recipe and materials", () => {
    expect(index.get(BENCH.id)!.sources).toContainEqual({
      type: "craft",
      label: "Inspo Card: DIY Bench",
      href: "/furniture/diy-bench#craft",
      parts: [
        { key: BROKEN.id, name: "Broken Wood", qty: 5 },
        { key: TIMBER.id, name: "Raw Timber", qty: 2 },
      ],
    });
    expect(index.get(BROKEN.id)!.uses).toEqual([
      { type: "recipe", label: "DIY Bench", href: "/furniture/diy-bench#craft", qty: 5 },
    ]);
    expect(index.get(BENCH_CARD.id)!.uses).toEqual([
      { type: "teaches", label: "DIY Bench", href: "/furniture/diy-bench" },
    ]);
  });

  it("reads shop prices and source notes", () => {
    expect(index.get(TIMBER.id)!.sources).toEqual([
      { type: "note", label: "Dropped when chopping", detail: "Apple Tree 27%" },
      {
        type: "shop",
        label: "Glenn's Goods: Supplies",
        href: "/shops/glenns-goods#glenn-supplies",
        detail: "1,200 Dough · Daily",
      },
    ]);
    expect(index.get(BENCH_CARD.id)!.sources).toEqual([
      { type: "note", label: "Obtained from", detail: "Memo Task Reward" },
    ]);
  });

  it("keeps plain names without a page findable", () => {
    expect(named("wheat seeds")).toMatchObject({ name: "Wheat Seeds", sources: [{ type: "shop" }] });
    expect(named("wheat seeds").href).toBeUndefined();
    expect(named("dough").sources).toEqual([
      {
        type: "reward",
        label: "Neighbor Keepsakes",
        href: "/neighbors#keepsakes",
        qty: 200,
        detail: "Tika · Stage 3",
      },
    ]);
  });

  it("counts dish ingredients and matches them to entries by name", () => {
    expect(index.get(PIE.id)!.sources).toEqual([
      { type: "cook", label: "Wheat + Fruit / Apple + Wheat", detail: "Oven" },
    ]);
    const dish = { type: "dish", label: "Fruit Pie", href: "/recipes/fruit-pie" };
    expect(index.get(WHEAT.id)!.uses).toEqual([{ ...dish, qty: 2 }]);
    expect(index.get(APPLE.id)!.uses).toContainEqual({ ...dish, qty: 1 });
    expect(named("fruit").uses).toEqual([{ ...dish, qty: 1 }]);
  });

  it("records gifts, tastes and requests by neighbor", () => {
    const tika = { label: "Tika", href: "/neighbors/tika" };
    expect(index.get(APPLE.id)!.uses).toEqual([
      { type: "dish", label: "Fruit Pie", href: "/recipes/fruit-pie", qty: 1 },
      { type: "loved", ...tika },
      { type: "request", label: "Tika", href: "/neighbors/tika#bond-quests", detail: "2 Apples" },
    ]);
    expect(index.get(TIMBER.id)!.uses).toContainEqual({ type: "liked", ...tika });
    expect(named("fruit dishes").uses).toEqual([{ type: "liked", ...tika }]);
    expect(named("ore").uses).toEqual([
      { type: "request", label: "Tika", href: "/neighbors/tika#bond-quests", detail: "3 ores" },
    ]);
    expect(index.get(BENCH.id)!.uses).toEqual([
      {
        type: "request",
        label: "Tika",
        href: "/neighbors/tika#data-neighbor-homes",
        qty: 1,
        detail: "Orchard Home",
      },
    ]);
    expect(index.has("name:dance")).toBe(false);
  });

  it("links flower parents and results", () => {
    expect(named("golden lily").sources).toEqual([
      {
        type: "breed",
        label: "Breeding pairs",
        href: "/tools/flower-breeding#flower-charts",
        detail: "White Lily + Yellow Lily",
      },
    ]);
    expect(named("white lily").uses).toEqual([
      {
        type: "parent",
        label: "Golden Lily",
        href: "/tools/flower-breeding#flower-charts",
        detail: "+ Yellow Lily",
      },
    ]);
  });

  it("drops a shop note the shop table already covers", () => {
    const sold = forage("9", "Lamp Oil", [
      { label: { eng: "How to get" }, value: { eng: "Glenn's Goods: 5 Dough" } },
    ]);
    const shop: DataTable = {
      title: { eng: "Shops" },
      sections: [
        {
          id: "glenn",
          title: { eng: "Glenn's Goods" },
          columns: [],
          rows: [{ item: [{ ref: sold.id, name: sold.name }], price: 5, currency: { eng: "Dough" } }],
        },
      ],
    };
    const input = { entities: [sold], locale: "eng" as const, formatNumber: String };
    expect(buildFinderIndex({ ...input, tables: {} })[0].sources).toEqual([
      { type: "note", label: "How to get", detail: "Glenn's Goods: 5 Dough" },
    ]);
    expect(buildFinderIndex({ ...input, tables: { shops: shop } })[0].sources).toEqual([
      { type: "shop", label: "Glenn's Goods", href: "/shops", detail: "5 Dough" },
    ]);
  });

  it("builds from entries alone when no table is reachable", () => {
    const bare = buildFinderIndex({ entities, tables: {}, locale: "eng", formatNumber: String });
    expect(bare.find((item) => item.key === BENCH.id)!.sources).toHaveLength(1);
  });
});

describe("reading requests and ingredients", () => {
  it("offers the names a request might mean", () => {
    expect(requestSubjects("2 Apples", "Apple")).toEqual(["apple", "apples", "appl"]);
    expect(requestSubjects("2 Mangoes", "")).toEqual(["mangoes", "mangoe", "mango"]);
    expect(requestSubjects("two saltwater fish", "")).toContain("saltwater fish");
  });

  it("splits ingredients into slots and alternatives", () => {
    expect(ingredientGroups("Fruit / Flower + Flower")).toEqual([["Fruit", "Flower"], ["Flower"]]);
    expect(ingredientGroups("")).toEqual([]);
    expect(ingredientGroups("??? + Wheat + ... / !!")).toEqual([["Wheat"]]);
    expect(ingredientGroups("Veggie Meat Dish + Veggie / Meat Dish")).toEqual([
      ["Veggie"],
      ["Meat Dish"],
      ["Veggie", "Meat Dish"],
    ]);
  });
});

describe("searching the item finder", () => {
  const items = [...build().values()];
  const index = prepareFinder(items);
  const names = (query: string) => searchFinder(index, query, 10).map((item) => item.name);

  it("ranks exact names over prefixes and inner matches", () => {
    expect(names("wheat")).toEqual(["Wheat", "Wheat Seeds"]);
    expect(names("wood")).toEqual(["Wood", "Broken Wood"]);
  });

  it("matches every typed word in any order", () => {
    expect(names("timber raw")).toEqual(["Raw Timber"]);
    expect(names("bench diy")).toEqual(["DIY Bench", "Inspo Card: DIY Bench"]);
  });

  it("forgives small typos, also in one word of several", () => {
    expect(names("timbr")).toEqual(["Raw Timber"]);
    expect(names("raw timbr")).toEqual(["Raw Timber"]);
    expect(names("brokn wood")).toEqual(["Broken Wood"]);
  });

  it("returns nothing for an empty or unknown query and respects the limit", () => {
    expect(names("  ")).toEqual([]);
    expect(names("zzzz")).toEqual([]);
    expect(searchFinder(index, "w", 2)).toHaveLength(2);
  });

  it("suggests the materials most recipes need", () => {
    expect(mostUsedMaterials(items, 5).map((item) => item.name)).toEqual(["Broken Wood", "Raw Timber"]);
  });

  it("starts with the materials and one finished example that has a source and a use", () => {
    const fact = (label: string) => ({ type: "recipe" as const, label });
    const item = (name: string, sources: number, uses: number): FinderItem => ({
      key: name,
      name,
      sources: Array.from({ length: sources }, (_, at) => ({ type: "shop" as const, label: `s${at}` })),
      uses: Array.from({ length: uses }, (_, at) => fact(`u${at}`)),
    });
    const starter = finderStarter([item("Wood", 1, 60), item("Resin", 0, 50), item("Sap", 2, 20), item("Lamp", 1, 0)])!;
    expect(starter.suggestions.map(({ name }) => name)).toEqual(["Wood", "Resin", "Sap"]);
    expect(starter.example.name).toBe("Sap");
    expect(finderStarter([item("Wood", 1, 60)])?.example.name).toBe("Wood");
    expect(finderStarter([item("Resin", 0, 5)])).toBeNull();
    expect(finderStarter([])).toBeNull();
  });

  it("orders facts by type", () => {
    expect(
      orderedFacts([
        { type: "note", label: "a" },
        { type: "shop", label: "b" },
      ]).map((fact) => fact.type),
    ).toEqual(["shop", "note"]);
  });
});
