import { describe, expect, it } from "vitest";
import type { DataMention, DataTable } from "@/lib/data-tables";
import type { Entity } from "@/types/game-data";
import { nameMentions, withNamedRows } from "./name-mentions";
import { listingsFromMentions } from "./shop-listing";

const entity = (kind: string, id: string, name: string) => ({ kind, id, name: { eng: name } }) as unknown as Entity;
const name = (eng: string) => ({ eng });
const table = (title: string, sections: DataTable["sections"]): DataTable => ({ title: name(title), sections });

const farming = table("Farming guide", [
  {
    id: "yield",
    title: name("Yield steps"),
    columns: [],
    rows: [
      { crops: name("Wheat, Rice, Dragon Fruit"), points: 30 },
      { crops: name("Tomato"), points: 60 },
    ],
  },
  {
    id: "radiant-colors",
    title: name("Radiant colors"),
    columns: [],
    rows: [{ crop: name("Wheat"), color: name("Aqua") }],
  },
]);

const drops = table("Drops", [
  {
    id: "stone-deposits",
    title: name("Stone deposits"),
    columns: [],
    rows: [
      { deposit: name("Chalcocite Deposit"), item: [{ name: name("Chalcocite Deposit") }], times: 5 },
      { deposit: name("Stone Deposit"), item: [{ name: name("Stone"), ref: "forage.1" }], times: 3 },
      { deposit: name("Iron Deposit (×5)"), item: [{ name: name("Iron Ore"), ref: "forage.2" }], times: 5 },
    ],
  },
]);

const sizes = table("Creature sizes", [
  {
    id: "critter",
    title: name("Shore"),
    columns: [],
    rows: [
      { creature: [{ name: name("Red Egg Crab") }], min: 41, max: 50 },
      { creature: [{ name: name("Moon Crab"), ref: "critter.2" }], min: 1, max: 2 },
    ],
  },
]);

const dye = table("Hair dye", [
  {
    id: "flowers",
    title: name("Flowers"),
    columns: [],
    rows: [{ colour: [{ name: name("Red Rose"), ref: "forage.9" }], countsAs: name("Red") }],
  },
  {
    id: "combinations",
    title: name("Combinations"),
    columns: [],
    rows: [
      { flowerA: name("Red"), flowerB: name("Teal"), dye: name("White") },
      { flowerA: name("Pink"), flowerB: name("Red"), dye: name("Purple") },
      { flowerA: name("Pink"), flowerB: name("Teal"), dye: name("Blue") },
    ],
  },
]);

const memos = table("Memos", [
  {
    id: "neighbor-memos",
    title: name("Neighbor memos"),
    columns: [],
    rows: [
      { memo: name("Nerina's Voice"), description: name("I should catch a crab to use for Seafood Congee.") },
      { memo: name("Seafood Congee Delivery"), description: name("Bring it over.") },
      { memo: name("Unrelated"), description: name("Nothing about food here.") },
    ],
  },
]);

const dish = (id: string, label: string) =>
  ({
    kind: "recipe",
    id,
    name: { eng: label },
    materials: [],
    extra: [{ label: { eng: "Ingredients" }, value: { eng: "Fish + Rice" } }],
  }) as unknown as Entity;

describe("memo mentions of dishes", () => {
  it("finds a dish named inside a memo title or description", () => {
    const found = nameMentions(dish("recipe.1", "Seafood Congee"), [], { quests: memos });
    expect(found).toHaveLength(1);
    expect(found[0].rows).toHaveLength(2);
  });

  it("does not match part of a longer word or a crafting recipe", () => {
    expect(nameMentions(dish("recipe.2", "Sea"), [], { quests: memos })).toEqual([]);
    expect(nameMentions({ ...entity("recipe", "recipe.3", "Seafood Congee"), materials: [{}] } as unknown as Entity, [], { quests: memos })).toEqual([]);
  });
});

describe("nameMentions", () => {
  it("joins a crop to the farming rows that list it by name", () => {
    const found = nameMentions(entity("forage", "forage.30215", "Wheat"), [], { farming });
    expect(found.map((mention) => mention.section.id)).toEqual(["radiant-colors", "yield"]);
    expect(found[1].rows).toEqual([{ crops: name("Wheat, Rice, Dragon Fruit"), points: 30 }]);
    expect(found[0].key).toBe("farming");
  });

  it("ignores kinds a join does not cover", () => {
    expect(nameMentions(entity("neighbor", "neighbor.1", "Wheat"), [], { farming })).toEqual([]);
  });

  it("finds a deposit by its unlinked name and keeps rows that already link", () => {
    const found = nameMentions(entity("forage", "forage.7", "Chalcocite Deposit"), [], { drops });
    expect(found).toHaveLength(1);
    expect(found[0].rows).toHaveLength(1);
    expect(nameMentions(entity("forage", "forage.1", "Stone"), [], { drops })).toEqual([]);
  });

  it("ignores a count suffix on a deposit name", () => {
    const found = nameMentions(entity("forage", "forage.8", "Iron Deposit"), [], { drops });
    expect(found[0].rows).toHaveLength(1);
  });

  it("gives a creature without a link its size row", () => {
    const found = nameMentions(entity("critter", "critter.1", "Red Egg Crab"), [], { "creature-sizes": sizes });
    expect(found[0].rows[0]).toMatchObject({ min: 41, max: 50 });
    expect(nameMentions(entity("critter", "critter.2", "Moon Crab"), [], { "creature-sizes": sizes })).toEqual([]);
  });

  it("adds only the missing rows to a section the entity already has", () => {
    const own: DataMention[] = [
      {
        key: "drops",
        title: name("Drops"),
        section: { id: "stone-deposits", title: name("Stone deposits"), columns: [] },
        rows: [drops.sections[0].rows[1]],
      },
    ];
    const found = nameMentions(entity("forage", "forage.7", "Chalcocite Deposit"), own, { drops });
    expect(found).toHaveLength(1);
    expect(found[0].rows).toHaveLength(2);
    const merged = withNamedRows(own, found);
    expect(merged).toHaveLength(1);
    expect(merged[0].rows).toHaveLength(2);
    expect(nameMentions(entity("forage", "forage.7", "Chalcocite Deposit"), found, { drops })).toEqual([]);
  });

  it("lists the dye pairs of a flower from the color it counts as", () => {
    const own: DataMention[] = [
      {
        key: "hair-dye",
        title: name("Hair dye"),
        section: { id: "flowers", title: name("Flowers"), columns: [] },
        rows: dye.sections[0].rows,
      },
    ];
    const found = nameMentions(entity("forage", "forage.9", "Red Rose"), own, { "hair-dye": dye });
    expect(found).toHaveLength(1);
    expect(found[0].rows).toHaveLength(2);
    expect(withNamedRows(own, found).map((mention) => mention.section.id)).toEqual(["flowers", "combinations"]);
    expect(nameMentions(entity("forage", "forage.9", "Red Rose"), [], { "hair-dye": dye })).toEqual([]);
  });
  it("finds an item sold under its name in every shelf of the shops table", () => {
    const shops = table("Shops", [
      {
        id: "glenn-crop-seeds",
        title: name("Glenn's Goods: Crop seeds"),
        columns: [],
        rows: [{ item: [{ name: name("Wheat Seeds") }], price: 2, currency: name("Dough") }],
      },
      {
        id: "glenn-crop-seeds-daily",
        title: name("Glenn's Goods: Crop seeds (daily picks)"),
        columns: [],
        rows: [
          { item: [{ name: name("Wheat Seeds") }], price: 2, currency: name("Dough") },
          { item: [{ name: name("Rice Seeds") }], price: 3, currency: name("Dough") },
        ],
      },
    ]);
    const found = nameMentions(entity("item", "item.1", "Wheat Seeds"), [], { shops });
    expect(found.map((mention) => mention.section.id)).toEqual(["glenn-crop-seeds", "glenn-crop-seeds-daily"]);
    expect(found[1].rows).toHaveLength(1);
    expect(nameMentions(entity("item", "item.2", "Tomato Seeds"), [], { shops })).toEqual([]);
    expect(nameMentions(entity("clothing", "clothing.1", "Wheat Seeds"), [], { shops })).toEqual([]);
  });

  it("gives clothing the wardrobe price of its Neighbor version, which is an entry of its own", () => {
    const sold = (ref: string, eng: string, price: number) => ({ item: [{ ref, name: name(eng) }], price, currency: name("Neighbor Outfit Token") });
    const shops = table("Shops", [
      { id: "wardrobe", title: name("Neighbor Wardrobe"), columns: [], rows: [sold("forage.1160371", "Sunny Orange Sneakers", 300), sold("clothing.60517", "Sleepymoon Slippers", 300)] },
      { id: "glenn-supplies", title: name("Glenn's Goods: Supplies"), columns: [], rows: [sold("forage.1", "Sunny Orange Sneakers", 5)] },
    ]);
    const sneakers = entity("clothing", "clothing.60371", "Sunny Orange Sneakers");
    const found = nameMentions(sneakers, [], { shops });
    expect(found.map((mention) => mention.section.id)).toEqual(["wardrobe"]);
    expect(listingsFromMentions(sneakers.id, found, "eng")).toMatchObject([{ price: 300, currencyKey: "Neighbor Outfit Token" }]);
    expect(nameMentions(sneakers, found, { shops })).toEqual([]);
    expect(nameMentions(entity("clothing", "clothing.1", "Sunny Orange Helmet"), [], { shops })).toEqual([]);
    expect(nameMentions(entity("furniture", "furniture.1", "Sunny Orange Sneakers"), [], { shops })).toEqual([]);
  });

  it("lists the season keepsakes that name a currency or an item without a page link", () => {
    const season = table("Season of Snowfall", [
      {
        id: "neighbor-keepsakes",
        title: name("Neighbor Keepsakes"),
        columns: [],
        rows: [
          { stage: 1, reward: [{ name: name("Dough"), qty: 1000 }] },
          { stage: 2, reward: [{ name: name("Sea Whistle") }] },
        ],
      },
    ]);
    const found = nameMentions(entity("currency", "currency.1", "Dough"), [], { "season-of-snowfall": season });
    expect(found).toHaveLength(1);
    expect(found[0].rows).toEqual([season.sections[0].rows[0]]);
    expect(nameMentions(entity("furniture", "furniture.1", "Dough"), [], { "season-of-snowfall": season })).toEqual([]);
  });
});
