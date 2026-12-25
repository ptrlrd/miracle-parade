import { describe, expect, it } from "vitest";
import {
  MAX_CRAFT_QTY,
  addCraft,
  addCraftSet,
  buildCraftData,
  craftCatalogOf,
  decodeCrafts,
  encodeCrafts,
  materialCatalogOf,
  removeCraft,
  setCraftQty,
  shopOffers,
  summarizeCrafts,
  type CraftLine,
} from "./crafting";
import type { DataTable } from "./data-tables";
import type { Forage, Furniture, Recipe } from "@/types/game-data";

const base = { description: {}, visibility: "public" as const };

function forage(id: string, name: string, french?: string): Forage {
  return {
    ...base,
    id: `forage.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "forage",
    catalogNo: Number(id),
    name: french ? { eng: name, fra: french } : { eng: name },
    locations: [],
    sellPrice: { value: null },
  };
}

function furniture(id: string, name: string): Furniture {
  return {
    ...base,
    id: `furniture.${id}`,
    slug: name.toLowerCase().replace(/ /g, "-"),
    kind: "furniture",
    catalogNo: Number(id),
    name: { eng: name },
    icon: `https://cdn.example/${id}.webp`,
    setTheme: { value: null },
    category: "basic",
    size: { value: null },
    sellPrice: { value: null },
  };
}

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

const WOOD = forage("1", "Broken Wood", "Bois cassé");
const STONE = forage("2", "Stone");
const WHEAT = forage("3", "Wheat", "Blé");
const MILK = forage("4", "Milk");

const CHAIR = furniture("10", "Harvest Chair");
const TABLE = furniture("11", "Harvest Table");
const LAMP = furniture("12", "Harvest Lamp");

const material = (entity: Forage, qty: number) => ({ item: { kind: entity.kind, id: entity.id }, qty });

const CHAIR_CARD = recipe("110", "Inspo Card: Harvest Chair", {
  output: { kind: "furniture", id: CHAIR.id },
  materials: [material(WOOD, 5), material(STONE, 2)],
});
const TABLE_CARD = recipe("111", "Inspo Card: Harvest Table", {
  output: { kind: "furniture", id: TABLE.id },
  materials: [material(WOOD, 8)],
});
const BRIDGE_CARD = recipe("112", "Inspo Card: Wooden Bridge", { materials: [material(WOOD, 20)] });
const BROKEN_CARD = recipe("113", "Inspo Card: Lost Thing", {
  materials: [{ item: { kind: "forage", id: "forage.404" }, qty: 1 }],
});
const NAILS_CARD = recipe("114", "Inspo Card: Nails", { outputQty: 4, materials: [material(STONE, 1)] });
const DONUT = recipe("200", "Fruit Donut", {
  extra: [
    {
      label: { eng: "Ingredients" },
      value: { eng: "Wheat + Fruit + Fruit + Milk", fra: "Blé + Fruit (fr) + Fruit (fr) + Lait" },
    },
  ],
});
const PLAIN_DISH = recipe("201", "Burnt Mess");

const SHOPS: DataTable = {
  title: { eng: "Shops" },
  sections: [
    {
      id: "glenn-supplies",
      title: { eng: "Glenn's Goods: Supplies" },
      columns: [],
      rows: [
        { item: [{ name: { eng: "Milk" } }], price: 10, currency: { eng: "Dough" } },
        { item: [{ ref: STONE.id, name: STONE.name }], price: 7, currency: { eng: "Dough" } },
        { item: [{ ref: WOOD.id, name: WOOD.name }], price: 90, currency: { eng: "Footprint" } },
      ],
    },
    {
      id: "glenn-offers",
      title: { eng: "Glenn's Goods: Offers" },
      columns: [],
      rows: [{ item: [{ ref: STONE.id, name: STONE.name, qty: 2 }], price: 5, currency: { eng: "Dough" } }],
    },
  ],
};

const SETS: DataTable = {
  title: { eng: "Furniture Sets" },
  sections: [
    {
      id: "sets",
      title: { eng: "Sets" },
      columns: [],
      rows: [
        {
          set: { eng: "Harvest", fra: "Moisson" },
          count: 3,
          pieces: [
            { ref: CHAIR.id, name: CHAIR.name },
            { ref: TABLE.id, name: TABLE.name },
            { ref: LAMP.id, name: LAMP.name },
          ],
        },
        { set: { eng: "Shop Only" }, count: 1, pieces: [{ ref: LAMP.id, name: LAMP.name }] },
      ],
    },
  ],
};

const input = {
  recipes: [CHAIR_CARD, TABLE_CARD, BRIDGE_CARD, BROKEN_CARD, NAILS_CARD, DONUT, PLAIN_DISH],
  entities: [WOOD, STONE, WHEAT, MILK, CHAIR, TABLE, LAMP],
  shops: SHOPS,
  furnitureSets: SETS,
};
const data = buildCraftData({ ...input, locale: "eng" });
const catalog = craftCatalogOf(data.craftables);
const materials = materialCatalogOf(data.materials);

describe("reading recipes", () => {
  it("names a furniture recipe after the piece it makes", () => {
    expect(catalog.get("110")).toEqual({
      key: "110",
      name: "Harvest Chair",
      type: "furniture",
      kind: "furniture",
      href: "/furniture/harvest-chair",
      icon: "https://cdn.example/10.webp",
      makes: 1,
      output: CHAIR.id,
      parts: [
        { key: WOOD.id, qty: 5 },
        { key: STONE.id, qty: 2 },
      ],
    });
  });

  it("keeps a recipe with no known output under its own name", () => {
    expect(catalog.get("112")).toMatchObject({
      name: "Inspo Card: Wooden Bridge",
      type: "other",
      kind: "recipe",
      href: "/recipes/inspo-card:-wooden-bridge",
    });
  });

  it("leaves out recipes it cannot list in full", () => {
    expect(catalog.has("113")).toBe(false);
    expect(catalog.has("201")).toBe(false);
  });

  it("reads dish ingredients, linking the ones that are entries", () => {
    expect(catalog.get("200")).toMatchObject({
      type: "dish",
      parts: [
        { key: WHEAT.id, qty: 1 },
        { key: "name:fruit", qty: 2 },
        { key: MILK.id, qty: 1 },
      ],
    });
    expect(materials.get(WHEAT.id)?.href).toBe("/gallery/wheat");
    expect(materials.get("name:fruit")).toEqual({ key: "name:fruit", name: "Fruit" });
  });

  it("shows names in the visitor's language", () => {
    const french = buildCraftData({ ...input, locale: "fra" });
    const names = new Map(french.materials.map((each) => [each.key, each.name]));
    expect(names.get(WOOD.id)).toBe("Bois cassé");
    expect(names.get("name:fruit")).toBe("Fruit (fr)");
    expect(french.sets[0].name).toBe("Moisson");
  });

  it("lists only sets with something to craft", () => {
    expect(data.sets).toEqual([{ key: "harvest", name: "Harvest", size: 3, pieces: ["110", "111"] }]);
  });
});

describe("shop prices", () => {
  it("takes the cheapest Dough price per piece, by entry or by name", () => {
    const offers = shopOffers(SHOPS, "eng");
    expect(offers.get(STONE.id)).toEqual({
      price: 2.5,
      label: "Glenn's Goods: Offers",
      href: "/shops/glenns-goods#glenn-offers",
    });
    expect(offers.get("name:milk")?.price).toBe(10);
    expect(offers.has(WOOD.id)).toBe(false);
    expect(materials.get(MILK.id)?.shop?.price).toBe(10);
    expect(materials.get(WOOD.id)?.shop).toBeUndefined();
  });
});

describe("adding up materials", () => {
  it("sums materials across everything picked", () => {
    const summary = summarizeCrafts(
      [
        { key: "110", qty: 2 },
        { key: "111", qty: 1 },
        { key: "200", qty: 3 },
      ],
      catalog,
      materials,
    );
    expect(summary.needs.map((need) => [need.material.name, need.qty, need.cost])).toEqual([
      ["Broken Wood", 18, undefined],
      ["Fruit", 6, undefined],
      ["Stone", 4, 10],
      ["Milk", 3, 30],
      ["Wheat", 3, undefined],
    ]);
    expect(summary.crafted).toBe(6);
    expect(summary.shopTotal).toBe(40);
    expect(summary.soldInShops).toBe(2);
    expect(summary.notSold).toBe(3);
  });

  it("says nothing is sold rather than pricing it at zero", () => {
    const summary = summarizeCrafts([{ key: "112", qty: 1 }], catalog, materials);
    expect(summary.soldInShops).toBe(0);
    expect(summary.notSold).toBe(1);
    expect(summary.needs[0].cost).toBeUndefined();
  });

  it("crafts in batches when a recipe makes several", () => {
    const summary = summarizeCrafts([{ key: "114", qty: 9 }], catalog, materials);
    expect(summary.needs[0].qty).toBe(3);
  });

  it("ignores lines for recipes it does not know", () => {
    expect(summarizeCrafts([{ key: "nope", qty: 2 }], catalog, materials).needs).toEqual([]);
  });
});

describe("editing the crafting list", () => {
  it("adds, counts up, sets and removes", () => {
    let lines: CraftLine[] = addCraft([], "110");
    lines = addCraft(lines, "110", 2);
    lines = addCraft(lines, "111");
    expect(lines).toEqual([
      { key: "110", qty: 3 },
      { key: "111", qty: 1 },
    ]);
    expect(setCraftQty(lines, "111", 5000)[1].qty).toBe(MAX_CRAFT_QTY);
    expect(setCraftQty(lines, "111", 0)[1].qty).toBe(1);
    expect(removeCraft(lines, "110")).toEqual([{ key: "111", qty: 1 }]);
  });

  it("adds every craftable piece of a set at once", () => {
    const lines = addCraftSet([{ key: "111", qty: 2 }], data.sets[0]);
    expect(lines).toEqual([
      { key: "111", qty: 3 },
      { key: "110", qty: 1 },
    ]);
  });
});

describe("sharing a crafting list by link", () => {
  it("round-trips through the address", () => {
    const lines = [
      { key: "110", qty: 2 },
      { key: "200", qty: 1 },
    ];
    expect(encodeCrafts(lines)).toBe("110.2_200");
    expect(decodeCrafts("110.2_200", catalog)).toEqual(lines);
  });

  it("drops what it cannot read", () => {
    expect(decodeCrafts("999_110.0_110.4_x.y_111.99999_112", catalog)).toEqual([
      { key: "110", qty: 1 },
      { key: "112", qty: 1 },
    ]);
    expect(decodeCrafts(undefined, catalog)).toEqual([]);
  });
});
