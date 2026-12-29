import { describe, expect, it } from "vitest";
import type { MarketBoardData, MarketPartner } from "@/lib/editor-api";
import {
  currentBoard,
  FILLING_REFRESH_MS,
  listFillingUp,
  nextEnd,
  quietReadsAfter,
  refreshAfter,
  RETRY_MS,
} from "./market-live";

const at = (time: string, day = 28) => `2026-12-${day}T${time}:00+00:00`;
const ms = (time: string, day = 28) => Date.parse(at(time, day));
const PRICES_END = at("19:00");
const STOCK_ENDS = at("05:00", 29);
const offer = (starCode: string, price: number, source: "partner" | "player", until: string) => ({
  starCode,
  price,
  source,
  until,
});

const partner: MarketPartner = {
  cropPlanets: 4000,
  cropsCheckedAt: at("12:55"),
  cropsSince: at("11:00"),
  cropsUntil: PRICES_END,
  shopPlanets: 4300,
  shopCheckedAt: at("12:55"),
  shopSince: at("05:00"),
  shopUntil: STOCK_ENDS,
};

const board = {
  server: "europe",
  now: at("12:56"),
  cropsUntil: PRICES_END,
  shopUntil: STOCK_ENDS,
  planets: 4001,
  shopPlanets: 4301,
  shopItems: 2,
  partner,
  crops: [
    {
      id: "corn",
      min: 12,
      max: 48,
      best: 48,
      planets: 4001,
      offers: [
        offer("EUR-AAAA1111", 48, "partner", PRICES_END),
        offer("EUR-BBBB2222", 30, "player", PRICES_END),
      ],
    },
    { id: "rice", min: 12, max: 48, best: 40, planets: 900, offers: [offer("EUR-AAAA1111", 40, "partner", PRICES_END)] },
  ],
  shop: [
    {
      id: "lamp",
      price: 300,
      best: 200,
      planets: 900,
      offers: [offer("EUR-BBBB2222", 280, "player", STOCK_ENDS)],
    },
    { id: "sofa", price: 300, best: 200, planets: 12, offers: [] },
  ],
} as unknown as MarketBoardData;

const withPartner = (changes: Partial<MarketPartner>): MarketBoardData => ({
  ...board,
  partner: { ...partner, ...changes },
});

describe("a board on a page that stays open", () => {
  it("is shown as it came until its first price ends", () => {
    expect(currentBoard(board, ms("18:59"))).toBe(board);
  });

  it("drops every price at the price change of the server and keeps the stock", () => {
    const shown = currentBoard(board, ms("19:00"));
    expect([shown.crops, shown.planets]).toEqual([[], 0]);
    expect(shown.partner).toMatchObject({ cropPlanets: 0, cropsUntil: null, cropsSince: PRICES_END });
    expect([shown.shopItems, shown.shopPlanets]).toEqual([2, 4301]);
  });

  it("drops the stock at the daily reset of the server", () => {
    const shown = currentBoard(board, ms("05:00", 29));
    expect([shown.shop, shown.shopItems, shown.shopPlanets]).toEqual([[], 0, 0]);
    expect(shown.partner).toMatchObject({ shopPlanets: 0, shopUntil: null, shopSince: STOCK_ENDS });
  });

  it("keeps the count of a list that goes on when one posted planet leaves it", () => {
    const mixed = {
      ...board,
      crops: [
        {
          ...board.crops[0],
          offers: [board.crops[0].offers[0], { ...board.crops[0].offers[1], until: at("12:58") }],
        },
      ],
    } as MarketBoardData;
    expect(currentBoard(mixed, ms("12:59")).crops[0].planets).toBe(4000);
  });
});

describe("when the page reads the board again", () => {
  const thin = { ...withPartner({ cropPlanets: 200 }), crops: [] };

  it("is when the first price on it ends", () => {
    expect(nextEnd(board, ms("12:56"))).toBe(ms("19:00"));
    expect(refreshAfter({ data: board, failed: false, quietReads: 0 }, ms("18:56"))).toBe(4 * 60_000);
  });

  it("is at once when that moment passed while the page slept", () => {
    expect(refreshAfter({ data: board, failed: false, quietReads: 0 }, ms("21:00"))).toBe(0);
  });

  it("is every few minutes while scans come in, and soon after a failure", () => {
    expect(refreshAfter({ data: thin, failed: false, quietReads: 1 }, ms("12:57"))).toBe(FILLING_REFRESH_MS);
    expect(refreshAfter({ data: board, failed: true, quietReads: 2 }, ms("15:00"))).toBe(RETRY_MS);
  });

  it("goes on every few minutes while no scanned crop price has come in yet", () => {
    const gap = { ...withPartner({ cropPlanets: 0, cropsCheckedAt: null, cropsUntil: null }), crops: [] };
    expect(refreshAfter({ data: gap, failed: false, quietReads: 9 }, ms("14:00"))).toBe(FILLING_REFRESH_MS);
    expect(quietReadsAfter({ data: gap, quietReads: 9 }, withPartner({ cropPlanets: 200 }))).toBe(0);
  });

  it("waits for the next end once two reads in a row brought no new planets", () => {
    expect(refreshAfter({ data: thin, failed: false, quietReads: 2 }, ms("12:57"))).toBe(ms("19:00") - ms("12:57"));
  });
});

describe("reads that brought no new planets", () => {
  const held = { data: board, quietReads: 1 };

  it("are counted one after another", () => {
    expect(quietReadsAfter(null, board)).toBe(0);
    expect(quietReadsAfter(held, board)).toBe(2);
    expect(quietReadsAfter(held, withPartner({ cropPlanets: 3999 }))).toBe(2);
  });

  it("start over when a list grows, when prices or stock change, and on another server", () => {
    expect(quietReadsAfter(held, withPartner({ cropPlanets: 4001 }))).toBe(0);
    expect(quietReadsAfter(held, withPartner({ shopPlanets: 4301 }))).toBe(0);
    expect(quietReadsAfter(held, withPartner({ cropPlanets: 10, cropsSince: PRICES_END }))).toBe(0);
    expect(quietReadsAfter(held, withPartner({ shopPlanets: 10, shopSince: STOCK_ENDS }))).toBe(0);
    expect(quietReadsAfter(held, { ...board, server: "asia" })).toBe(0);
  });
});

describe("a list that still fills up", () => {
  const thin = { ...partner, cropPlanets: 212 };

  it("is one far shorter than the other list, or one that just changed", () => {
    expect(listFillingUp(thin, "crops", ms("13:00"))).toEqual({ since: at("11:00") });
    expect(listFillingUp(partner, "crops", ms("11:30"))).toEqual({ since: at("11:00") });
    expect(listFillingUp(partner, "goods", ms("05:30"))).toEqual({ since: at("05:00") });
  });

  it("is not a full list, nor a board without scanned planets", () => {
    expect(listFillingUp(partner, "crops", ms("13:00"))).toBeNull();
    expect(listFillingUp(thin, "goods", ms("13:00"))).toBeNull();
    expect(listFillingUp(null, "crops", ms("13:00"))).toBeNull();
  });

  it("goes without a time when nobody knows when prices changed", () => {
    expect(listFillingUp({ ...thin, cropsSince: null }, "crops", ms("13:00"))).toEqual({ since: null });
  });
});
