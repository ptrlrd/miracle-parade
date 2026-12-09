import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  EMPTY_MEMORY,
  MAX_MARKET_GOODS,
  MAX_RECENT_GOODS,
  PRICE_CHANGE_LOCAL_HOURS,
  RESET_LOCAL_HOURS,
  buildMarketCatalog,
  checkMarketDraft,
  lastTurn,
  buildMarketSearch,
  marketItemHref,
  marketSearchHref,
  nextTurn,
  parseMarketMemory,
  readMarketAddress,
  rememberGoods,
  searchMarket,
  timeLeft,
  wantedFirst,
  wantedGroups,
  writeMarketAddress,
  type MarketCatalog,
  type MarketDraft,
} from "./market-board";

const species = (key: string, name: Record<string, string>, min: number, max: number, ref?: string) => ({
  key,
  crop: [{ name, ...(ref ? { ref } : {}) }],
  base: min * 2,
  min,
  max,
});

const CROPS: DataTable = {
  title: { eng: "Greenmarket crops" },
  sections: [
    {
      id: "crops",
      title: { eng: "Crops" },
      columns: [],
      rows: [
        species("tomato", { eng: "Tomato", jpn: "トマト", chs: "番茄" }, 12, 48, "crop.tomato"),
        species("rice", { eng: "Rice", chs: "水稻" }, 6, 24),
        species("wheat", { eng: "Wheat" }, 6, 24, "forage.wheat"),
        species("melon", { eng: "Melon" }, 12, 48, "crop.unlisted"),
        species("Bad Key", { eng: "Bad" }, 1, 2),
        species("upside-down", { eng: "Odd" }, 9, 2),
        { key: "nameless", crop: [], min: 1, max: 2 },
        species("tomato", { eng: "Tomato again" }, 1, 2),
      ],
    },
  ],
};

const WANTED = [
  {
    start: "2026-11-30T06:00:00",
    end: "2026-12-07T05:59:59",
    groups: [{ crops: [{ eng: "Melon" }], value: 50 }],
  },
  {
    start: "2026-12-07T06:00:00",
    end: "2026-12-14T05:59:59",
    groups: [
      { crops: [{ chs: "水稻", eng: "Paddy" }, { eng: " wheat " }, { eng: "Unknown" }], value: 50 },
      { crops: [{ eng: "Rice" }, { eng: "Tomato" }], value: 50 },
      { crops: [{ eng: "Rice" }, { eng: "Tomato" }], value: 50 },
    ],
  },
];

const row = (ref: string, price: number, restocks: string) => ({
  item: [{ ref, name: { eng: ref } }],
  price,
  restocks: { eng: restocks },
});

const SHOPS: DataTable = {
  title: { eng: "Shops" },
  sections: [
    {
      id: "glenn-offers",
      title: { eng: "Glenn's Goods: Offers" },
      columns: [],
      rows: [row("furniture.sofa", 450, "Temporary offer")],
    },
    {
      id: "glenn-furniture",
      title: { eng: "Glenn's Goods: Furniture" },
      columns: [],
      rows: [
        row("furniture.lamp", 300, "Daily rotation, 1 a day"),
        row("furniture.sofa", 900, "Daily rotation, 1 a day"),
        row("furniture.unknown", 100, "Daily rotation, 1 a day"),
      ],
    },
    {
      id: "glenn-supplies",
      title: { eng: "Glenn's Goods: Supplies" },
      columns: [],
      rows: [row("furniture.shelf", 10, "Always in stock")],
    },
    {
      id: "loomix-picks",
      title: { eng: "Loomix Mart: Picks" },
      columns: [],
      rows: [row("clothing.hat", 60, "Daily rotation, 1 a day")],
    },
  ],
};

const CATALOG: MarketCatalog = buildMarketCatalog({
  crops: CROPS,
  grown: [
    {
      id: "crop.tomato",
      kind: "crop",
      slug: "tomato",
      name: { eng: "Tomato" },
      icon: "https://cdn.test/tomato.webp",
    },
    { id: "forage.wheat", kind: "forage", slug: "wheat", name: { eng: "Wheat" } },
  ],
  stocked: [
    { id: "furniture.lamp", kind: "furniture", name: { eng: "Lamp" }, icon: "https://cdn.test/lamp.webp" },
    { id: "furniture.sofa", kind: "furniture", name: { eng: "Sofa" } },
    { id: "furniture.shelf", kind: "furniture", name: { eng: "Shelf" } },
    { id: "clothing.hat", kind: "clothing", name: { eng: "Hat" } },
  ],
  shops: SHOPS,
  wanted: WANTED,
  locale: "jpn",
});

const DRAFT: MarketDraft = {
  starCode: " abcd-1234 ",
  server: "europe",
  name: "  Mochi ",
  prices: { "tomato": "40" },
  goods: ["furniture.lamp"],
};

describe("the market catalog", () => {
  it("lists one crop per species, with its wiki entry when there is one", () => {
    expect(CATALOG.crops).toEqual([
      {
        id: "tomato",
        name: "トマト",
        english: "Tomato",
        min: 12,
        max: 48,
        entity: { id: "crop.tomato", kind: "crop", slug: "tomato", icon: "https://cdn.test/tomato.webp" },
      },
      { id: "rice", name: "Rice", min: 6, max: 24 },
      { id: "wheat", name: "Wheat", min: 6, max: 24, entity: { id: "forage.wheat", kind: "forage", slug: "wheat" } },
      { id: "melon", name: "Melon", min: 12, max: 48 },
    ]);
  });

  it("reads the wanted crops of each period as species keys", () => {
    expect(CATALOG.periods).toEqual([
      { start: "2026-11-30T06:00:00", end: "2026-12-07T05:59:59", groups: [["melon"]] },
      {
        start: "2026-12-07T06:00:00",
        end: "2026-12-14T05:59:59",
        groups: [
          ["rice", "wheat"],
          ["rice", "tomato"],
        ],
      },
    ]);
  });

  it("finds this week's wanted crops in server time", () => {
    const opensInAsia = Date.UTC(2026, 11, 6, 22, 0);
    expect(wantedGroups(CATALOG.periods, "asia", opensInAsia)).toEqual([
      ["rice", "wheat"],
      ["rice", "tomato"],
    ]);
    expect(wantedGroups(CATALOG.periods, "europe", opensInAsia)).toEqual([["melon"]]);
    expect(wantedGroups(CATALOG.periods, "america", Date.UTC(2026, 11, 14, 11, 0))).toEqual([]);
    expect(wantedGroups([], "asia", opensInAsia)).toEqual([]);
  });

  it("puts wanted crops first and keeps the rest in order", () => {
    const ordered = wantedFirst(CATALOG.crops, [["wheat", "rice"], ["melon"]]);
    expect(ordered.map((crop) => crop.id)).toEqual(["rice", "wheat", "melon", "tomato"]);
    expect(wantedFirst(CATALOG.crops, []).map((crop) => crop.id)).toEqual([
      "tomato",
      "rice",
      "wheat",
      "melon",
    ]);
  });

  it("lists the daily shelves of Glenn's Goods once, at the regular price", () => {
    expect(CATALOG.goods).toEqual([
      {
        id: "furniture.lamp",
        name: "Lamp",
        kind: "furniture",
        icon: "https://cdn.test/lamp.webp",
        price: 300,
        shelf: "Furniture",
      },
      { id: "furniture.sofa", name: "Sofa", kind: "furniture", price: 900, shelf: "Furniture" },
    ]);
  });

  it("is empty when the backend gave nothing", () => {
    expect(
      buildMarketCatalog({
        crops: null,
        grown: [],
        stocked: [],
        shops: null,
        wanted: null,
        locale: "eng",
      }),
    ).toEqual({ crops: [], goods: [], periods: [] });
  });
});

describe("server clocks", () => {
  const noonUtc = Date.UTC(2026, 11, 8, 12, 0);

  it("finds the last and next price change in server time", () => {
    expect(lastTurn("europe", PRICE_CHANGE_LOCAL_HOURS, noonUtc)).toBe(Date.UTC(2026, 11, 8, 11));
    expect(nextTurn("europe", PRICE_CHANGE_LOCAL_HOURS, noonUtc)).toBe(Date.UTC(2026, 11, 8, 19));
    expect(lastTurn("america", PRICE_CHANGE_LOCAL_HOURS, noonUtc)).toBe(Date.UTC(2026, 11, 8, 1));
    expect(lastTurn("asia", PRICE_CHANGE_LOCAL_HOURS, noonUtc)).toBe(noonUtc);
    expect(nextTurn("asia", PRICE_CHANGE_LOCAL_HOURS, noonUtc)).toBe(Date.UTC(2026, 11, 9, 4));
  });

  it("finds the daily reset", () => {
    expect(lastTurn("america", RESET_LOCAL_HOURS, noonUtc)).toBe(Date.UTC(2026, 11, 8, 11));
    expect(nextTurn("america", RESET_LOCAL_HOURS, noonUtc)).toBe(Date.UTC(2026, 11, 9, 11));
    expect(lastTurn("tw", RESET_LOCAL_HOURS, noonUtc)).toBe(Date.UTC(2026, 11, 7, 22));
  });

  it("counts down in hours and minutes", () => {
    expect(timeLeft(noonUtc + 7 * 3_600_000 + 61_000, noonUtc)).toEqual({ hours: 7, minutes: 2 });
    expect(timeLeft(noonUtc - 5, noonUtc)).toEqual({ hours: 0, minutes: 0 });
  });
});

describe("a listing draft", () => {
  const refusal = (changes: Partial<MarketDraft>) => {
    const result = checkMarketDraft({ ...DRAFT, ...changes }, CATALOG);
    return result.ok ? null : result.error;
  };

  it("is cleaned into what the API takes", () => {
    expect(checkMarketDraft(DRAFT, CATALOG)).toEqual({
      ok: true,
      listing: {
        starCode: "ABCD-1234",
        server: "europe",
        name: "Mochi",
        crops: [{ id: "tomato", price: 40 }],
        shop: ["furniture.lamp"],
      },
    });
  });

  it("drops items the catalog does not have and repeated picks", () => {
    const result = checkMarketDraft(
      { ...DRAFT, goods: ["furniture.lamp", "furniture.lamp", "furniture.shelf", "clothing.hat"] },
      CATALOG,
    );
    expect(result.ok && result.listing.shop).toEqual(["furniture.lamp"]);
  });

  it("is refused with the reason", () => {
    expect(refusal({ starCode: "abc" })).toBe("code");
    expect(refusal({ server: "moon" })).toBe("server");
    expect(refusal({ name: "M".repeat(21) })).toBe("nameLong");
    expect(refusal({ name: "@mochi" })).toBe("mention");
    expect(refusal({ name: "mochi.gg" })).toBe("link");
    expect(refusal({ prices: { "tomato": "" } })).toBe("priceMissing");
    expect(refusal({ prices: { "tomato": "11" } })).toBe("priceRange");
    expect(refusal({ prices: { "tomato": "49" } })).toBe("priceRange");
    expect(refusal({ prices: {}, goods: [] })).toBe("empty");
    expect(refusal({ prices: { "crop.tomato": "20" }, goods: [] })).toBe("empty");
  });

  it("names the crop whose price is wrong", () => {
    const result = checkMarketDraft({ ...DRAFT, prices: { "wheat": "25" } }, CATALOG);
    expect(!result.ok && result.crop?.id).toBe("wheat");
  });

  it("takes the edges of the range", () => {
    expect(refusal({ prices: { "tomato": "12", "wheat": "24" } })).toBeNull();
  });

  it("allows at most the capped number of shop items", () => {
    const goods = Array.from({ length: MAX_MARKET_GOODS + 1 }, (_, at) => ({
      id: `furniture.${at}`,
      name: `Item ${at}`,
      kind: "furniture" as const,
      shelf: "Furniture",
    }));
    const catalog = { ...CATALOG, goods };
    const ids = goods.map((good) => good.id);
    expect(checkMarketDraft({ ...DRAFT, goods: ids.slice(0, MAX_MARKET_GOODS) }, catalog).ok).toBe(
      true,
    );
    const result = checkMarketDraft({ ...DRAFT, goods: ids }, catalog);
    expect(!result.ok && result.error).toBe("tooMany");
  });
});

describe("what the browser remembers", () => {
  it("survives missing and broken values", () => {
    expect(parseMarketMemory(null)).toEqual(EMPTY_MEMORY);
    expect(parseMarketMemory("{not json")).toEqual(EMPTY_MEMORY);
    expect(parseMarketMemory('"text"')).toEqual(EMPTY_MEMORY);
  });

  it("keeps only well-formed fields", () => {
    const raw = JSON.stringify({
      starCode: "abcd-1234",
      server: "moon",
      name: 7,
      token: "t".repeat(43),
      recent: ["furniture.lamp", 3, "x".repeat(90)],
    });
    expect(parseMarketMemory(raw)).toEqual({
      starCode: "ABCD-1234",
      server: "",
      name: "",
      token: "t".repeat(43),
      recent: ["furniture.lamp"],
    });
  });

  it("puts new picks first and caps the list", () => {
    expect(rememberGoods(["a", "b"], ["c", "a"])).toEqual(["c", "a", "b"]);
    const many = Array.from({ length: 30 }, (_, at) => String(at));
    expect(rememberGoods(many, ["new"])).toHaveLength(MAX_RECENT_GOODS);
  });
});

describe("the board address", () => {
  it("round-trips the view, the item, the server and the open form", () => {
    const params = new URLSearchParams();
    writeMarketAddress(params, {
      view: "goods",
      item: "furniture.lamp",
      share: true,
      server: "asia",
      query: "sweet bear",
    });
    expect(params.toString()).toBe(
      "view=goods&item=furniture.lamp&share=1&server=asia&q=sweet+bear",
    );
    expect(readMarketAddress(params)).toEqual({
      view: "goods",
      item: "furniture.lamp",
      share: true,
      server: "asia",
      query: "sweet bear",
    });
    writeMarketAddress(params, { view: "crops", item: null, share: false, server: null, query: "" });
    expect(params.toString()).toBe("");
  });

  it("ignores values it does not know", () => {
    const params = new URLSearchParams("view=moon&item=<b>&share=yes&server=moon");
    expect(readMarketAddress(params)).toEqual({
      view: "crops",
      item: null,
      share: false,
      server: null,
      query: "",
    });
    expect(readMarketAddress(new URLSearchParams(`q=${"x".repeat(90)}`)).query).toHaveLength(60);
  });

  it("links to a search on one server", () => {
    expect(marketSearchHref("corn dog", "tw")).toBe("/market?server=tw&q=corn+dog");
  });

  it("links to one item on one server", () => {
    expect(marketItemHref("crops", "rice", "asia")).toBe("/market?item=rice&server=asia");
    expect(marketItemHref("goods", "furniture.lamp", "europe")).toBe(
      "/market?view=goods&item=furniture.lamp&server=europe",
    );
  });
});

describe("searching today's market", () => {
  const index = buildMarketSearch({
    crops: [
      {
        id: "rice",
        name: { eng: "Rice", jpn: "イネ" },
        entity: null,
        best: 21,
        planets: 2,
      },
    ],
    goods: [
      {
        id: "furniture.sofa",
        kind: "furniture",
        icon: "https://cdn.test/sofa.webp",
        name: { eng: "Sofa", jpn: "ソファ" },
        planets: 3,
      },
      { id: "furniture.cafe", kind: "furniture", name: { eng: "Café Table" }, planets: 1 },
    ],
    catalog: CATALOG,
    locale: "jpn",
  });
  const found = (query: string) => searchMarket(index, query).map((hit) => `${hit.view}:${hit.id}`);

  it("finds crops and shop items together, in the visitor's language or English", () => {
    expect(found("イネ")).toEqual(["crops:rice"]);
    expect(found("rice")).toEqual(["crops:rice"]);
    expect(found("ソファ")).toEqual(["goods:furniture.sofa"]);
    expect(found("so")).toEqual(["goods:furniture.sofa"]);
  });

  it("ignores case and accents", () => {
    expect(found("CAFE tab")).toEqual(["goods:furniture.cafe"]);
    expect(found("café")).toEqual(["goods:furniture.cafe"]);
  });

  it("describes a posted hit with its price or planet count", () => {
    expect(searchMarket(index, "rice")[0]).toEqual({
      view: "crops",
      id: "rice",
      name: "イネ",
      posted: true,
      best: 21,
      planets: 2,
    });
    expect(searchMarket(index, "sofa")[0]).toEqual({
      view: "goods",
      id: "furniture.sofa",
      name: "ソファ",
      art: { id: "furniture.sofa", kind: "furniture", icon: "https://cdn.test/sofa.webp" },
      posted: true,
      planets: 3,
    });
  });

  it("still matches catalog items nobody posted, after the posted ones", () => {
    expect(found("トマト")).toEqual(["crops:tomato"]);
    expect(searchMarket(index, "tomato")[0]).toMatchObject({ posted: false, name: "トマト" });
    expect(found("lamp")).toEqual(["goods:furniture.lamp"]);
    expect(found("a")).toEqual([
      "goods:furniture.sofa",
      "goods:furniture.cafe",
      "crops:tomato",
      "crops:wheat",
      "goods:furniture.lamp",
    ]);
  });

  it("lists each item once, caps the list and returns nothing for an empty query", () => {
    expect(found("sofa")).toHaveLength(1);
    expect(searchMarket(index, "a", 2)).toHaveLength(2);
    expect(found("  ")).toEqual([]);
    expect(found("zzz")).toEqual([]);
  });

  it("works without a catalog", () => {
    const posted = buildMarketSearch({ crops: [], goods: [], locale: "eng" });
    expect(searchMarket(posted, "rice")).toEqual([]);
  });
});
