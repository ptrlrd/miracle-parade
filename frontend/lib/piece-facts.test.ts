import { describe, expect, it } from "vitest";
import type { ChecklistPiece } from "./checklists";
import type { DataTable } from "./data-tables";
import { arrangeChecklist, buildPieceFacts, validPieceFacts, type PieceFactsInput } from "./piece-facts";
import type { Entity, ExtraDetail, Forage, Furniture, Item, Localized, Recipe, Shop, SourceLine } from "@/types/game-data";

const base = { description: {}, visibility: "public" as const, catalogNo: 1 };
const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const row = (label: string, value: string): ExtraDetail => ({ label: { eng: label }, value: { eng: value } });

function furniture(id: string, name: string, patch: Partial<Furniture> = {}): Furniture {
  return {
    ...base,
    id: `furniture.${id}`,
    slug: slugOf(name),
    kind: "furniture",
    name: { eng: name },
    setTheme: { value: null },
    category: "basic",
    size: { value: null },
    sellPrice: { value: null },
    ...patch,
  };
}

function forage(id: string, name: Localized, extra?: ExtraDetail[]): Forage {
  return {
    ...base,
    id: `forage.${id}`,
    slug: slugOf(name.eng ?? ""),
    kind: "forage",
    name,
    locations: [],
    sellPrice: { value: null },
    ...(extra ? { extra } : {}),
  };
}

function card(id: string, output: Entity, materials: [Forage, number][], patch: Partial<Recipe> = {}): Recipe {
  return {
    ...base,
    id: `recipe.${id}`,
    slug: `inspo-card-${output.slug}`,
    kind: "recipe",
    name: { eng: `Inspo Card: ${output.name.eng}` },
    output: { kind: output.kind, id: output.id },
    outputQty: 1,
    materials: materials.map(([item, qty]) => ({ item: { kind: item.kind, id: item.id }, qty })),
    unlock: { value: null },
    ...patch,
  };
}

const source = (type: string, label: string, price?: number, currency?: string): SourceLine => ({
  type,
  label: { eng: label },
  ...(price === undefined ? {} : { price }),
  ...(currency === undefined ? {} : { currency: { eng: currency } }),
});

const WOOD = forage("1", { eng: "Broken Wood", fra: "Bois cassé" });
const STONE = forage("2", { eng: "Stone" });
const TREE = forage("3", { eng: "Pink Tree" }, [
  row("Grown from", "Pink Tree Seed"),
  row("Picked from", "Pink Tree Plant"),
]);

const BENCH = furniture("1101", "DIY Bench", {
  buyPrice: { value: 60 },
  sources: { value: [source("reward", "Memo Task Reward")] },
});
const FENCE = furniture("20", "Fence", { sources: { value: [source("crafting", "Crafting at the DIY Bench")] } });
const CUP = furniture("30", "Cup", { sources: { value: [source("shop", "Glenn's Goods", 60, "Dough")] } });
const MIRROR = furniture("31", "Mirror");
const TABLE = furniture("32", "Prize Table");
const FLOWERBOX = furniture("40", "Fragrant Flowerbox #2", { buyPrice: { value: 630 } });
const ARCH = furniture("41", "Garden Arch", {
  buyPrice: { value: 900 },
  sources: { value: [source("shop", "Redeemed at Giftarium")] },
});
const GIFT = furniture("42", "Gift Lamp", { extra: [row("Obtained from", "Friendship Surprise Box")] });
const ROCKET = furniture("43", "Paper Rocket", { sources: { value: [source("shop", "Rocket Stand", 5, "Star")] } });

const shop = (slug: string, name: string, prefix: string): Shop => ({
  ...base,
  id: `shop.${slug}`,
  slug,
  kind: "shop",
  name: { eng: name },
  currencies: [],
  stock: { table: "shops", prefix },
});

const listed = (entity: Entity, price: number, currency: string, qty?: number) => ({
  item: [{ ref: entity.id, name: entity.name, ...(qty ? { qty } : {}) }],
  price,
  currency: { eng: currency },
});

const SHOP_TABLE: DataTable = {
  title: { eng: "Shops" },
  sections: [
    {
      id: "glenn-offers",
      title: { eng: "Glenn's Goods: Temporary half-price offers" },
      columns: [],
      rows: [listed(CUP, 60, "Dough"), listed(BENCH, 0, "Dough")],
    },
    {
      id: "glenn-home-goods",
      title: { eng: "Glenn's Goods: Home goods" },
      columns: [],
      rows: [listed(CUP, 120, "Dough"), listed(FENCE, 20, "Dough"), listed(MIRROR, 45, "Dough", 2)],
    },
    {
      id: "loomix-starter-picks",
      title: { eng: "Loomix Mart Daily New: Starter picks" },
      columns: [],
      rows: [listed(CUP, 400, "Footprint")],
    },
    {
      id: "prize-kiosk-84",
      title: { eng: "Prize Kiosk: Furniture" },
      columns: [],
      rows: [listed(TABLE, 800, "Bazaar Jelly")],
    },
  ],
};

const INPUT: PieceFactsInput = {
  recipes: [
    card("111101", BENCH, [[WOOD, 5]], { extra: [row("Obtained from", "Memo Task Reward")] }),
    card("120", FENCE, [[WOOD, 3], [STONE, 1]], { outputQty: 4 }),
  ],
  materials: [],
  pieces: [BENCH, FENCE, CUP, MIRROR, TABLE, FLOWERBOX, ARCH, GIFT, ROCKET, WOOD, STONE, TREE],
  shops: [shop("glenns-goods", "Glenn's Goods", "glenn-"), shop("loomix-mart", "Loomix Mart", "loomix-")],
  shopTable: SHOP_TABLE,
  locale: "eng",
};

const facts = buildPieceFacts(INPUT);
const piece = (entity: Entity, qty = 1): ChecklistPiece => ({ ref: entity.id, qty, name: entity.name.eng ?? "" });
const names = (rows: readonly { piece: ChecklistPiece }[]) => rows.map((each) => each.piece.name);

describe("what is known about each piece", () => {
  it("reads the card source from the recipe's Obtained from row and names no station the data does not name", () => {
    expect(facts.pieces[BENCH.id]).toEqual({
      craft: { makes: 1, parts: [{ key: WOOD.id, qty: 5 }] },
      card: "Memo Task Reward",
    });
    expect(facts.pieces[FENCE.id].station).toBe("Crafting at the DIY Bench");
    expect(facts.pieces[FENCE.id].card).toBeUndefined();
  });

  it("never offers a piece for its buyPrice alone", () => {
    expect(JSON.stringify(facts)).not.toMatch(/630|900/);
    expect(facts.pieces[BENCH.id].shops).toBeUndefined();
    expect(facts.pieces[FLOWERBOX.id]).toBeUndefined();
    expect(facts.pieces[ARCH.id]).toEqual({ other: ["Redeemed at Giftarium"] });
  });

  it("prefers the regular price over a temporary offer and keeps currencies apart", () => {
    expect(facts.pieces[CUP.id].shops).toEqual([
      { shop: "Glenn's Goods", href: "/shops/glenns-goods", price: 120, currency: "Dough" },
      { shop: "Loomix Mart", href: "/shops/loomix-mart", price: 400, currency: "Footprints" },
    ]);
  });

  it("marks a price that only a temporary offer has", () => {
    const only = { ...SHOP_TABLE, sections: SHOP_TABLE.sections.slice(0, 1) };
    expect(buildPieceFacts({ ...INPUT, shopTable: only }).pieces[CUP.id].shops).toEqual([
      expect.objectContaining({ price: 60, limited: true }),
    ]);
  });

  it("takes a priced shop source when the shop tables do not list the piece", () => {
    expect(facts.pieces[ROCKET.id].shops).toEqual([{ shop: "Rocket Stand", price: 5, currency: "Stars" }]);
  });

  it("uses the Obtained from row without sources, and the growing rows for plants", () => {
    expect(facts.pieces[GIFT.id]).toEqual({ other: ["Friendship Surprise Box"] });
    expect(facts.pieces[TREE.id]).toEqual({ grown: { label: "Picked from", value: "Pink Tree Plant" } });
  });

  it("reads an item's Obtained from row", () => {
    const token = { ...base, id: "item.5", slug: "token", kind: "item", name: { eng: "Token" }, extra: [row("Obtained from", "Quests")] };
    const built = buildPieceFacts({ ...INPUT, pieces: [token as unknown as Item] });
    expect(built.pieces["item.5"]).toEqual({ other: ["Quests"] });
  });

  it("names materials in the language asked for and sends only the ones crafting uses", () => {
    const french = buildPieceFacts({ ...INPUT, locale: "fra" });
    expect(french.materials.map((material) => material.name)).toEqual(["Bois cassé", "Stone"]);
  });

  it("keeps the facts but drops links that leave the site", () => {
    const offer = { shop: "Mart", price: 5, currency: "Dough" };
    const bolt = { key: "item.1", name: "Bolt" };
    for (const href of ["//elsewhere.test", "https://elsewhere.test", "javascript:alert(1)", "/\\elsewhere.test", 7]) {
      expect(validPieceFacts({ pieces: { a: { shops: [{ ...offer, href }] } }, materials: [{ ...bolt, href }] })).toEqual({
        pieces: { a: { shops: [offer] } },
        materials: [bolt],
      });
    }
  });

  it("skips an empty shop row", () => {
    const offer = { shop: "Mart", price: 5, currency: "Dough" };
    expect(validPieceFacts({ pieces: { a: { shops: [null, offer] } }, materials: [] })).toEqual({
      pieces: { a: { shops: [offer] } },
      materials: [],
    });
  });

  it("survives the trip through JSON and refuses anything else", () => {
    expect(validPieceFacts(JSON.parse(JSON.stringify(facts)))).toEqual(facts);
    for (const bad of [null, [], {}, { pieces: [], materials: [] }, { pieces: {}, materials: [{}] }, { pieces: { a: null }, materials: [] }]) {
      expect(validPieceFacts(bad)).toBeNull();
    }
  });
});

describe("the order of a checklist", () => {
  it("puts each piece under the first way that is known", () => {
    const arranged = arrangeChecklist(
      [FENCE, BENCH, CUP, ARCH, TREE, FLOWERBOX].map((entity) => piece(entity)),
      {},
      {},
      facts,
    );
    expect(names(arranged.craft)).toEqual(["Fence", "DIY Bench"]);
    expect(arranged.buy.map((group) => [group.shop, names(group.rows)])).toEqual([["Glenn's Goods", ["Cup"]]]);
    expect(names(arranged.other)).toEqual(["Garden Arch", "Pink Tree"]);
    expect(names(arranged.none)).toEqual(["Fragrant Flowerbox #2"]);
    expect(arranged.done).toEqual([]);
  });

  it("puts the craft with the most missing first, and keeps ticked rows where they were at opening", () => {
    const pieces = [piece(BENCH, 2), piece(FENCE, 9), piece(CUP)];
    const opened = { [CUP.id]: 1 };
    const later = arrangeChecklist(pieces, { ...opened, [FENCE.id]: 9 }, opened, facts);
    expect(names(later.craft)).toEqual(["Fence", "DIY Bench"]);
    expect(later.craft[0].missing).toBe(0);
    expect(names(later.done)).toEqual(["Cup"]);
    const nextVisit = { ...opened, [FENCE.id]: 9 };
    expect(names(arrangeChecklist(pieces, nextVisit, nextVisit, facts).done)).toEqual(["Fence", "Cup"]);
  });

  it("totals each shop by currency for what is still missing", () => {
    const arranged = arrangeChecklist(
      [piece(CUP, 3), piece(MIRROR, 3), piece(TABLE, 2)],
      { [CUP.id]: 1 },
      { [CUP.id]: 1 },
      facts,
    );
    expect(arranged.buy.map((group) => [group.shop, group.totals])).toEqual([
      ["Glenn's Goods", [{ currency: "Dough", amount: 120 * 2 + 68 }]],
      ["Prize Kiosk", [{ currency: "Bazaar Jellies", amount: 1600 }]],
    ]);
  });

  it("never adds two currencies of one shop together", () => {
    const mixed = {
      ...facts,
      pieces: {
        [CUP.id]: { shops: [{ shop: "Fair", price: 10, currency: "Dough" }] },
        [TABLE.id]: { shops: [{ shop: "Fair", price: 7, currency: "Star" }] },
      },
    };
    expect(arrangeChecklist([piece(CUP, 2), piece(TABLE)], {}, {}, mixed).buy[0].totals).toEqual([
      { currency: "Dough", amount: 20 },
      { currency: "Star", amount: 7 },
    ]);
  });

  it("sums shared materials for what is missing and rounds up by how many a craft makes", () => {
    const pieces = [piece(BENCH, 3), piece(FENCE, 6)];
    const { materials } = arrangeChecklist(pieces, { [BENCH.id]: 1, [FENCE.id]: 1 }, {}, facts);
    expect(materials.map((line) => [line.material.name, line.qty])).toEqual([
      ["Broken Wood", 2 * 5 + 2 * 3],
      ["Stone", 2],
    ]);
    expect(materials[0].neededFor.map((each) => each.name)).toEqual(["DIY Bench", "Fence"]);
    const allMade = { [BENCH.id]: 3, [FENCE.id]: 6 };
    expect(arrangeChecklist(pieces, allMade, {}, facts).materials).toEqual([]);
  });
});
