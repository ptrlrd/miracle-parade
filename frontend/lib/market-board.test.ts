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
  closestGroup,
  cropArt,
  cropChoices,
  hasDuplicateCrop,
  keptDeviceToken,
  pictureDraft,
  pictureRows,
  readTwice,
  cropPriceFits,
  goodKinds,
  goodPriceCeiling,
  headlinePrice,
  meterPosition,
  planetStepError,
  goodSorts,
  sortGoods,
  stepPrice,
  missingWanted,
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
  withCrop,
  wantedFirst,
  wantedGroups,
  writeMarketAddress,
  type MarketCatalog,
  type MarketDraft,
  type PictureRow,
} from "./market-board";

const RICE_ICON = "https://cdn.miracleparade.com/icons/market/rice.webp";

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
        { ...species("rice", { eng: "Rice", chs: "水稻" }, 6, 24), icon: RICE_ICON },
        species("wheat", { eng: "Wheat" }, 6, 24, "forage.wheat"),
        { ...species("melon", { eng: "Melon" }, 12, 48), icon: "https://elsewhere.test/melon.webp" },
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
  starCode: " eur-abcd1234 ",
  server: "europe",
  name: "  Mochi ",
  prices: { tomato: "40" },
  goods: ["furniture.lamp"],
  goodPrices: {},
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
        icon: "https://cdn.test/tomato.webp",
      },
      { id: "rice", name: "Rice", min: 6, max: 24, icon: RICE_ICON },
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
        perDay: 1,
      },
      { id: "furniture.sofa", name: "Sofa", kind: "furniture", price: 900, shelf: "Furniture", perDay: 1 },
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
        starCode: "EUR-ABCD1234",
        server: "europe",
        name: "Mochi",
        crops: [{ id: "tomato", price: 40 }],
        shop: [{ id: "furniture.lamp", price: 300 }],
      },
    });
  });

  it("drops items the catalog does not have and repeated picks", () => {
    const result = checkMarketDraft(
      { ...DRAFT, goods: ["furniture.lamp", "furniture.lamp", "furniture.shelf", "clothing.hat"] },
      CATALOG,
    );
    expect(result.ok && result.listing.shop).toEqual([{ id: "furniture.lamp", price: 300 }]);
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

  it("takes a price outside the usual range only when the listing already holds it", () => {
    const draft = { ...DRAFT, prices: { wheat: "25" } };
    const held = [{ id: "wheat", price: 25 }];
    expect(checkMarketDraft(draft, CATALOG, [], null, held).ok).toBe(true);
    expect(checkMarketDraft(draft, CATALOG, [], null, [{ id: "wheat", price: 26 }])).toMatchObject({
      error: "priceRange",
    });
    expect(checkMarketDraft(draft, CATALOG, [], null, [{ id: "tomato", price: 25 }]).ok).toBe(false);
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
      starCode: "eur-abcd1234",
      server: "moon",
      name: 7,
      token: "t".repeat(43),
      recent: ["furniture.lamp", 3, "x".repeat(90)],
    });
    expect(parseMarketMemory(raw)).toEqual({
      starCode: "EUR-ABCD1234",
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

  it("keeps the Trading tab in the address and reads it back", () => {
    const params = new URLSearchParams();
    writeMarketAddress(params, { view: "trading", item: null, share: false, server: "tw", query: "lamp" });
    expect(params.toString()).toBe("view=trading&server=tw&q=lamp");
    expect(readMarketAddress(params)).toEqual({
      view: "trading",
      item: null,
      share: false,
      server: "tw",
      query: "lamp",
    });
    expect(readMarketAddress(new URLSearchParams("view=trading")).view).toBe("trading");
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

describe("crop pictures", () => {
  const [tomato, rice, wheat, melon] = CATALOG.crops;

  it("uses the wiki entry's picture, then the crop's own, then none", () => {
    expect(cropArt(tomato)).toEqual({
      id: "crop.tomato",
      kind: "crop",
      icon: "https://cdn.test/tomato.webp",
    });
    expect(cropArt(rice)).toEqual({ id: "rice", kind: "crop", icon: RICE_ICON });
    expect(cropArt(wheat)).toEqual({ id: "forage.wheat", kind: "forage" });
    expect(cropArt(melon)).toBeUndefined();
  });

  it("takes a posted crop's picture from the board", () => {
    expect(cropArt({ id: "rice", entity: null, icon: RICE_ICON })).toEqual({
      id: "rice",
      kind: "crop",
      icon: RICE_ICON,
    });
    expect(cropArt({ id: "rice", entity: null, icon: null })).toBeUndefined();
  });

  it("shows the picture in search results", () => {
    const index = buildMarketSearch({ crops: [], goods: [], catalog: CATALOG, locale: "eng" });
    expect(searchMarket(index, "rice")[0].art).toEqual({ id: "rice", kind: "crop", icon: RICE_ICON });
    expect(searchMarket(index, "melon")[0].art).toBeUndefined();
  });
});

describe("this week's wanted crops in a draft", () => {
  const wanted = ["rice", "wheat", "tomato"];
  const draft = (prices: Record<string, string>): MarketDraft => ({ ...DRAFT, prices });
  const missing = (prices: Record<string, string>) =>
    missingWanted(draft(prices), CATALOG, wanted).map((crop) => crop.id);

  it("asks for every wanted crop, even on a listing with shop items only", () => {
    expect(missing({})).toEqual(["tomato", "rice", "wheat"]);
    const result = checkMarketDraft(draft({}), CATALOG, wanted);
    expect(!result.ok && result.error).toBe("wantedMissing");
  });

  it("asks for the rest when some are given", () => {
    expect(missing({ rice: "9" })).toEqual(["tomato", "wheat"]);
    expect(missing({ rice: "9", wheat: " " })).toEqual(["tomato", "wheat"]);
    expect(missing({ melon: "20" })).toEqual(["tomato", "rice", "wheat"]);
    const result = checkMarketDraft(draft({ rice: "9", tomato: "20" }), CATALOG, wanted);
    expect(!result.ok && result.error).toBe("wantedMissing");
    expect(!result.ok && result.missing?.map((crop) => crop.id)).toEqual(["wheat"]);
  });

  it("accepts all three, with extras", () => {
    const prices = { rice: "9", wheat: "12", tomato: "20", melon: "30" };
    expect(missing(prices)).toEqual([]);
    const result = checkMarketDraft(draft(prices), CATALOG, wanted);
    expect(result.ok && result.listing.crops.map((crop) => crop.id)).toEqual([
      "tomato",
      "rice",
      "wheat",
      "melon",
    ]);
  });

  it("asks for nothing when the server has no wanted crops", () => {
    expect(checkMarketDraft(draft({ rice: "9" }), CATALOG, []).ok).toBe(true);
    expect(checkMarketDraft(draft({ rice: "9" }), CATALOG).ok).toBe(true);
  });

  it("starts on the group a saved listing fits best", () => {
    const groups = [
      ["rice", "wheat"],
      ["rice", "tomato"],
    ];
    expect(closestGroup(groups, {})).toBe(0);
    expect(closestGroup(groups, { tomato: "20" })).toBe(1);
    expect(closestGroup(groups, { rice: "9" })).toBe(0);
    expect(closestGroup([], { rice: "9" })).toBe(0);
  });
});

describe("shop item prices in a draft", () => {
  const priced = (goodPrices: Record<string, string>, goods = ["furniture.lamp", "furniture.sofa"]) =>
    checkMarketDraft({ ...DRAFT, goods, goodPrices }, CATALOG);

  it("sends the usual price when none is typed and the typed one when there is one", () => {
    const result = priced({ "furniture.lamp": " 250 ", "furniture.sofa": "" });
    expect(result.ok && result.listing.shop).toEqual([
      { id: "furniture.lamp", price: 250 },
      { id: "furniture.sofa", price: 900 },
    ]);
    const plain = priced({});
    expect(plain.ok && plain.listing.shop).toEqual([
      { id: "furniture.lamp", price: 300 },
      { id: "furniture.sofa", price: 900 },
    ]);
  });

  it("allows 1 up to twice the usual price", () => {
    expect(goodPriceCeiling({ price: 300 })).toBe(600);
    expect(goodPriceCeiling({})).toBe(9_999_999);
    expect(priced({ "furniture.lamp": "1", "furniture.sofa": "1800" }).ok).toBe(true);
    for (const bad of ["0", "601", "abc", "12.5"]) {
      const result = priced({ "furniture.lamp": bad });
      expect(!result.ok && result.error, bad).toBe("goodPrice");
      expect(!result.ok && result.good?.id).toBe("furniture.lamp");
    }
  });

  it("ignores prices of items that are not picked", () => {
    const result = priced({ "furniture.sofa": "5000" }, ["furniture.lamp"]);
    expect(result.ok && result.listing.shop).toEqual([{ id: "furniture.lamp", price: 300 }]);
  });

  it("checks a crop price against its range", () => {
    const [tomato] = CATALOG.crops;
    expect(cropPriceFits(tomato, "12")).toBe(true);
    expect(cropPriceFits(tomato, " 48 ")).toBe(true);
    expect(cropPriceFits(tomato, "49")).toBe(false);
    expect(cropPriceFits(tomato, "")).toBe(false);
    expect(cropPriceFits(tomato, undefined)).toBe(false);
  });

  it("shows the cheapest posted price of a shop item in search", () => {
    const index = buildMarketSearch({
      crops: [],
      goods: [
        { id: "furniture.sofa", kind: "furniture", name: { eng: "Sofa" }, best: 450, planets: 2 },
        { id: "furniture.lamp", kind: "furniture", name: { eng: "Lamp" }, best: null, planets: 1 },
      ],
      locale: "eng",
    });
    expect(searchMarket(index, "sofa")[0]).toMatchObject({ best: 450, planets: 2 });
    expect(searchMarket(index, "lamp")[0].best).toBeUndefined();
  });
});

describe("the goods grid", () => {
  const good = (id: string, planets: number, best: number | null, price: number | null, at: string) => ({
    id,
    kind: "furniture" as const,
    price,
    best,
    planets,
    offers: [{ savedAt: at }],
  });
  const goods = [
    good("a", 1, null, 300, "2026-12-08T10:00:00+00:00"),
    good("b", 3, 250, 900, "2026-12-08T09:00:00+00:00"),
    good("c", 3, null, null, "2026-12-08T12:00:00+00:00"),
    { ...good("d", 2, 40, 50, "2026-12-08T11:00:00+00:00"), kind: "clothing" as const },
  ];
  const order = (sort: "listed" | "cheapest" | "newest") => sortGoods(goods, sort).map((each) => each.id);

  it("sorts by planets, by the lowest known price, or by the latest listing", () => {
    expect(order("listed")).toEqual(["b", "c", "d", "a"]);
    expect(order("cheapest")).toEqual(["d", "b", "a", "c"]);
    expect(order("newest")).toEqual(["c", "d", "a", "b"]);
  });

  it("offers the latest listing only when every row was posted by a player", () => {
    expect(goodSorts(false)).toEqual(["listed", "cheapest", "newest"]);
    expect(goodSorts(true)).toEqual(["listed", "cheapest"]);
  });

  it("lists the kinds that are on sale", () => {
    expect(goodKinds(goods)).toEqual(["furniture", "clothing"]);
    expect(goodKinds([])).toEqual([]);
  });
});

describe("crop price helpers", () => {
  const [tomato] = CATALOG.crops;

  it("places a price between the lowest and the highest", () => {
    expect(meterPosition(12, 12, 48)).toBe(0);
    expect(meterPosition(48, 12, 48)).toBe(1);
    expect(meterPosition(30, 12, 48)).toBe(0.5);
    expect(meterPosition(99, 12, 48)).toBe(1);
    expect(meterPosition(5, 5, 5)).toBe(1);
  });

  it("steps a price inside the range", () => {
    expect(stepPrice("", tomato, 1)).toBe("12");
    expect(stepPrice(undefined, tomato, -1)).toBe("48");
    expect(stepPrice("20", tomato, 1)).toBe("21");
    expect(stepPrice("48", tomato, 1)).toBe("48");
    expect(stepPrice("12", tomato, -1)).toBe("12");
    expect(stepPrice("900", tomato, -1)).toBe("48");
  });

  it("checks the planet step on its own", () => {
    expect(planetStepError(DRAFT)).toBeNull();
    expect(planetStepError({ ...DRAFT, starCode: "abc" })).toBe("code");
    expect(planetStepError({ ...DRAFT, server: "" })).toBe("server");
    expect(planetStepError({ ...DRAFT, name: "@mochi" })).toBe("mention");
  });
});

describe("fixing a scanned crop", () => {
  const row = (cropId: string, check = false): PictureRow => ({
    cropId,
    name: "scanned",
    price: "10",
    trend: "up",
    check,
  });
  const ids = (rows: readonly PictureRow[]) => rows.map((each) => each.cropId);

  it("offers the row's own crop and every crop no other row has", () => {
    const rows = [row("rice"), row("wheat")];
    const offered = cropChoices(CATALOG.crops, rows, 0).map((crop) => crop.id);
    expect(offered).toContain("rice");
    expect(offered).not.toContain("wheat");
    expect(offered).toContain("tomato");
  });

  it("offers every unused crop for a row with no crop", () => {
    const offered = cropChoices(CATALOG.crops, [row(""), row("rice")], 0).map((crop) => crop.id);
    expect(offered).not.toContain("rice");
    expect(offered).toContain("wheat");
  });

  it("changes one row's crop and clears its doubt flag", () => {
    const next = withCrop([row("rice", true), row("wheat")], 0, "tomato");
    expect(ids(next)).toEqual(["tomato", "wheat"]);
    expect(next[0].check).toBe(false);
    expect(next[0].price).toBe("10");
  });

  it("refuses a crop another row already has", () => {
    expect(ids(withCrop([row("rice"), row("wheat")], 0, "wheat"))).toEqual(["rice", "wheat"]);
  });
});

describe("a scan that reads the same crop twice", () => {
  const scanned = (...crops: (string | null)[]) => ({
    readable: true,
    rows: crops.map((id, index) => ({
      crop: id ? { id, icon: null } : null,
      name: `row ${index}`,
      price: 10 + index,
      trend: "up" as const,
      check: false,
    })),
  });

  it("keeps the crop on the first row only and flags the later one", () => {
    const rows = pictureRows(scanned("rice", "rice", "wheat") as never, CATALOG.crops);
    expect(rows.map((row) => row.cropId)).toEqual(["rice", "", "wheat"]);
    expect(rows.map(readTwice)).toEqual([false, true, false]);
    expect(hasDuplicateCrop(rows)).toBe(false);
  });

  it("does not flag a row the scan could not match at all", () => {
    const rows = pictureRows(scanned(null, "rice") as never, CATALOG.crops);
    expect(rows.map(readTwice)).toEqual([false, false]);
  });

  it("never lets a later row overwrite an earlier price", () => {
    const rows = [
      { cropId: "rice", name: "a", price: "10", trend: "up" as const, check: false },
      { cropId: "rice", name: "b", price: "99", trend: "up" as const, check: false },
    ];
    expect(hasDuplicateCrop(rows)).toBe(true);
    expect(pictureDraft(DRAFT, rows).prices).toEqual({ rice: "10" });
  });
});


describe("keptDeviceToken", () => {
  it("keeps the device key when a signed-in save issues none", () => {
    expect(keptDeviceToken("device-key", null)).toBe("device-key");
  });

  it("takes a newly issued key", () => {
    expect(keptDeviceToken("", "fresh")).toBe("fresh");
  });
});

describe("headlinePrice", () => {
  it("shows an unranked price when no price is in the usual range", () => {
    expect(headlinePrice({ best: 30, offers: [{ price: 30 }, { price: 140 }] })).toBe(30);
    expect(headlinePrice({ best: null, offers: [{ price: 4 }] })).toBe(4);
    expect(headlinePrice({ best: null, offers: [] })).toBeNull();
  });
});
