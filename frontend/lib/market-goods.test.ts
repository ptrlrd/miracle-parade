import { describe, expect, it } from "vitest";
import { EMPTY_DRAFT, MAX_MARKET_GOODS, checkMarketDraft, type MarketCatalog, type MarketGood } from "@/lib/market-board";
import {
  customPriceIds,
  fixedPrice,
  groupGoodsByShelf,
  hasCustomPrice,
  resetPrice,
  setCustomPrice,
  toggleGood,
} from "@/lib/market-goods";

const good = (id: string, shelf: string, price?: number, perDay?: number): MarketGood => ({
  id,
  name: id,
  kind: "furniture",
  shelf,
  ...(price ? { price } : {}),
  ...(perDay ? { perDay } : {}),
});

const LAMP = good("lamp", "Furniture", 300, 2);
const SOFA = good("sofa", "Furniture", 900, 2);
const TAPE = good("tape", "Supplies");
const CATALOG: MarketCatalog = { crops: [], goods: [LAMP, TAPE, SOFA], periods: [] };
const DRAFT = { ...EMPTY_DRAFT, starCode: "EUR-ABCD1234", server: "europe" };

describe("the Glenn's Goods picker", () => {
  it("groups items by shelf in catalog order and keeps the per-day count", () => {
    expect(groupGoodsByShelf(CATALOG.goods)).toEqual([
      { shelf: "Furniture", perDay: 2, goods: [LAMP, SOFA] },
      { shelf: "Supplies", perDay: undefined, goods: [TAPE] },
    ]);
  });

  it("toggles an item on with its fixed price and off again", () => {
    const on = toggleGood(DRAFT, LAMP);
    expect(on.goods).toEqual(["lamp"]);
    expect(on.goodPrices).toEqual({ lamp: "300" });
    const off = toggleGood(on, LAMP);
    expect(off.goods).toEqual([]);
    expect(off.goodPrices).toEqual({});
  });

  it("stops adding at the limit", () => {
    const goods = Array.from({ length: MAX_MARKET_GOODS }, (_, at) => `item${at}`);
    expect(toggleGood({ ...DRAFT, goods }, LAMP).goods).toHaveLength(MAX_MARKET_GOODS);
  });

  it("saves the fixed price without typing and a bare id when there is none", () => {
    const draft = toggleGood(toggleGood(DRAFT, LAMP), TAPE);
    const check = checkMarketDraft(draft, CATALOG);
    expect(check.ok && check.listing.shop).toEqual([{ id: "lamp", price: 300 }, "tape"]);
    expect(fixedPrice(TAPE)).toBe("");
  });

  it("round-trips a custom price and resets to the fixed one", () => {
    const custom = setCustomPrice(toggleGood(DRAFT, LAMP), LAMP, "150x");
    expect(custom.goodPrices.lamp).toBe("150");
    expect(hasCustomPrice(custom, LAMP)).toBe(true);
    const check = checkMarketDraft(custom, CATALOG);
    expect(check.ok && check.listing.shop).toEqual([{ id: "lamp", price: 150 }]);
    const back = resetPrice(custom, LAMP);
    expect(hasCustomPrice(back, LAMP)).toBe(false);
    expect(back.goodPrices.lamp).toBe("300");
  });

  it("saves the fixed price when the different-price box is emptied", () => {
    const emptied = setCustomPrice(toggleGood(DRAFT, LAMP), LAMP, "");
    expect(emptied.goodPrices.lamp).toBe("");
    const check = checkMarketDraft(emptied, CATALOG);
    expect(check.ok && check.listing.shop).toEqual([{ id: "lamp", price: 300 }]);
    const bare = checkMarketDraft(setCustomPrice(toggleGood(DRAFT, TAPE), TAPE, ""), CATALOG);
    expect(bare.ok && bare.listing.shop).toEqual(["tape"]);
  });

  it("loads an existing listing, opening the escape hatch only for custom prices", () => {
    const loaded = {
      ...DRAFT,
      goods: ["lamp", "sofa", "tape"],
      goodPrices: { lamp: "150", sofa: "900", tape: "" },
    };
    expect([...customPriceIds(loaded, CATALOG.goods)]).toEqual(["lamp"]);
  });
});
