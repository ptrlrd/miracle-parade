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
  greenmarketRange,
  lastTurn,
  marketItemHref,
  nextTurn,
  parseMarketMemory,
  readMarketAddress,
  rememberGoods,
  timeLeft,
  writeMarketAddress,
  type MarketCatalog,
  type MarketDraft,
} from "./market-board";

const range = (text: string) => [
  { label: { eng: "Greenmarket price range" }, value: { eng: text } },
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
  growable: [
    { id: "crop.tomato", kind: "crop", name: { eng: "Tomato", jpn: "トマト" }, extra: range("12–48 Dough") },
    { id: "forage.wheat", kind: "forage", name: { eng: "Wheat" }, extra: range("6-24 Dough") },
    { id: "crop.melon", kind: "crop", name: { eng: "Melon" } },
  ],
  stocked: [
    { id: "furniture.lamp", kind: "furniture", name: { eng: "Lamp" }, icon: "https://cdn.test/lamp.webp" },
    { id: "furniture.sofa", kind: "furniture", name: { eng: "Sofa" } },
    { id: "furniture.shelf", kind: "furniture", name: { eng: "Shelf" } },
    { id: "clothing.hat", kind: "clothing", name: { eng: "Hat" } },
  ],
  shops: SHOPS,
  locale: "jpn",
});

const DRAFT: MarketDraft = {
  starCode: " abcd-1234 ",
  server: "europe",
  name: "  Mochi ",
  prices: { "crop.tomato": "40" },
  goods: ["furniture.lamp"],
};

describe("the market catalog", () => {
  it("reads the Greenmarket range of a crop", () => {
    expect(greenmarketRange(range("1,200–4,800 Dough"))).toEqual({ min: 1200, max: 4800 });
    expect(greenmarketRange(range("soon"))).toBeNull();
    expect(greenmarketRange(undefined)).toBeNull();
  });

  it("lists crops with a range, in the visitor's language", () => {
    expect(CATALOG.crops).toEqual([
      { id: "crop.tomato", name: "トマト", kind: "crop", min: 12, max: 48 },
      { id: "forage.wheat", name: "Wheat", kind: "forage", min: 6, max: 24 },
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
    expect(buildMarketCatalog({ growable: [], stocked: [], shops: null, locale: "eng" })).toEqual({
      crops: [],
      goods: [],
    });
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
        crops: [{ id: "crop.tomato", price: 40 }],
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
    expect(refusal({ prices: { "crop.tomato": "" } })).toBe("priceMissing");
    expect(refusal({ prices: { "crop.tomato": "11" } })).toBe("priceRange");
    expect(refusal({ prices: { "crop.tomato": "49" } })).toBe("priceRange");
    expect(refusal({ prices: {}, goods: [] })).toBe("empty");
    expect(refusal({ prices: { "crop.melon": "20" }, goods: [] })).toBe("empty");
  });

  it("names the crop whose price is wrong", () => {
    const result = checkMarketDraft({ ...DRAFT, prices: { "forage.wheat": "25" } }, CATALOG);
    expect(!result.ok && result.crop?.id).toBe("forage.wheat");
  });

  it("takes the edges of the range", () => {
    expect(refusal({ prices: { "crop.tomato": "12", "forage.wheat": "24" } })).toBeNull();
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
  it("round-trips the view, the item and the open form", () => {
    const params = new URLSearchParams();
    writeMarketAddress(params, { view: "goods", item: "furniture.lamp", share: true });
    expect(params.toString()).toBe("view=goods&item=furniture.lamp&share=1");
    expect(readMarketAddress(params)).toEqual({ view: "goods", item: "furniture.lamp", share: true });
    writeMarketAddress(params, { view: "crops", item: null, share: false });
    expect(params.toString()).toBe("");
  });

  it("ignores values it does not know", () => {
    const params = new URLSearchParams("view=moon&item=<b>&share=yes");
    expect(readMarketAddress(params)).toEqual({ view: "crops", item: null, share: false });
  });

  it("links to one item", () => {
    expect(marketItemHref("crops", "crop.tomato")).toBe("/tools/market-board?item=crop.tomato");
    expect(marketItemHref("goods", "furniture.lamp")).toBe(
      "/tools/market-board?view=goods&item=furniture.lamp",
    );
  });
});
