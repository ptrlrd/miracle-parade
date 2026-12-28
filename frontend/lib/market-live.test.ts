import { describe, expect, it } from "vitest";
import type { MarketBoardData, MarketPartner } from "@/lib/editor-api";
import {
  currentBoard,
  FILLING_REFRESH_MS,
  listFillingUp,
  nextEnd,
  refreshAfter,
  RETRY_MS,
} from "./market-live";

const at = (time: string) => `2026-12-28T${time}:00+00:00`;
const ms = (time: string) => Date.parse(at(time));
const offer = (starCode: string, price: number, source: "partner" | "player", until: string) => ({
  starCode,
  price,
  source,
  until: at(until),
});

const partner: MarketPartner = {
  cropPlanets: 4000,
  cropsCheckedAt: at("12:55"),
  cropsSince: at("05:01"),
  cropsUntil: at("13:01"),
  shopPlanets: 4300,
  shopCheckedAt: at("12:55"),
  shopSince: at("10:00"),
  shopUntil: at("20:00"),
};

const board = {
  now: at("12:56"),
  cropsUntil: at("17:00"),
  shopUntil: at("20:00"),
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
        offer("USA-AAAA1111", 48, "partner", "13:01"),
        offer("USA-BBBB2222", 30, "player", "17:00"),
        offer("USA-CCCC3333", 90, "partner", "13:01"),
      ],
    },
    { id: "rice", min: 12, max: 48, best: 40, planets: 900, offers: [offer("USA-AAAA1111", 40, "partner", "13:01")] },
  ],
  shop: [
    {
      id: "lamp",
      price: 300,
      best: 200,
      planets: 900,
      offers: [offer("USA-BBBB2222", 280, "player", "20:01")],
    },
    { id: "sofa", price: 300, best: 200, planets: 12, offers: [] },
  ],
} as unknown as MarketBoardData;

describe("a board on a page that stays open", () => {
  it("is shown as it came until its first price ends", () => {
    expect(currentBoard(board, ms("13:00"))).toBe(board);
  });

  it("drops the scanned prices at the partner's end and counts only the rows left", () => {
    const shown = currentBoard(board, ms("13:01"));
    expect(shown.crops.map((crop) => [crop.id, crop.best, crop.planets])).toEqual([["corn", 30, 1]]);
    expect(shown.crops[0].offers.map((each) => each.starCode)).toEqual(["USA-BBBB2222"]);
    expect(shown.planets).toBe(1);
    expect(shown.partner).toMatchObject({ cropPlanets: 0, cropsUntil: null, cropsSince: at("13:01") });
    expect([shown.shopItems, shown.shopPlanets]).toEqual([2, 4301]);
  });

  it("drops the scanned stock at its own end", () => {
    const shown = currentBoard(board, ms("20:00"));
    expect(shown.shop.map((good) => [good.id, good.best, good.planets])).toEqual([["lamp", 280, 1]]);
    expect([shown.shopItems, shown.shopPlanets]).toEqual([1, 1]);
  });

  it("keeps the count of a list that goes on when one posted planet leaves it", () => {
    const mixed = {
      ...board,
      crops: [
        {
          ...board.crops[0],
          offers: [
            { ...board.crops[0].offers[0], until: at("18:00") },
            { ...board.crops[0].offers[1], until: at("12:58") },
          ],
        },
      ],
      partner: { ...partner, cropsUntil: at("18:00") },
    } as MarketBoardData;
    expect(currentBoard(mixed, ms("12:59")).crops[0].planets).toBe(4000);
  });
});

describe("when the page reads the board again", () => {
  it("is when the first price on it ends", () => {
    expect(nextEnd(board, ms("12:56"))).toBe(ms("13:01"));
    expect(refreshAfter({ data: board, failed: false }, ms("12:57"))).toBe(4 * 60_000);
  });

  it("is at once when that moment passed while the page slept", () => {
    expect(refreshAfter({ data: board, failed: false }, ms("15:00"))).toBe(0);
  });

  it("is every few minutes while scans come in, and soon after a failure", () => {
    const thin = { ...board, partner: { ...partner, cropPlanets: 200, cropsUntil: at("19:00") }, crops: [] };
    expect(refreshAfter({ data: thin, failed: false }, ms("12:57"))).toBe(FILLING_REFRESH_MS);
    expect(refreshAfter({ data: board, failed: true }, ms("15:00"))).toBe(RETRY_MS);
  });
});

describe("a list that still fills up", () => {
  const thin = { ...partner, cropPlanets: 212 };

  it("is one far shorter than the other list, or one that just changed", () => {
    expect(listFillingUp(thin, "crops", ms("12:00"))).toEqual({ since: at("05:01") });
    expect(listFillingUp(partner, "crops", ms("05:30"))).toEqual({ since: at("05:01") });
    expect(listFillingUp(partner, "goods", ms("10:30"))).toEqual({ since: at("10:00") });
  });

  it("is not a full list, nor a board without scanned planets", () => {
    expect(listFillingUp(partner, "crops", ms("12:00"))).toBeNull();
    expect(listFillingUp(thin, "goods", ms("12:00"))).toBeNull();
    expect(listFillingUp(null, "crops", ms("12:00"))).toBeNull();
  });

  it("goes without a time when nobody knows when prices changed", () => {
    expect(listFillingUp({ ...thin, cropsSince: null }, "crops", ms("12:00"))).toEqual({ since: null });
  });
});
