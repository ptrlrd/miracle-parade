import { describe, expect, it } from "vitest";
import { nextBoardChange } from "@/lib/market-board";
import type { PlanetOffer } from "./MarketParts";
import { withPage } from "./use-market-offers";

const offer = (starCode: string, price: number) => ({ starCode, price }) as PlanetOffer;

describe("pages of offers", () => {
  it("adds a page and keeps a planet that moved between pages once", () => {
    const first = [offer("USA-AAAA1111", 40), offer("USA-BBBB2222", 39)];
    const page = { offers: [offer("USA-BBBB2222", 39), offer("USA-CCCC3333", 38)] };
    expect(withPage(first, page).map((each) => each.starCode)).toEqual([
      "USA-AAAA1111",
      "USA-BBBB2222",
      "USA-CCCC3333",
    ]);
  });
});

describe("the countdown of the board", () => {
  const now = Date.parse("2026-12-28T18:00:00Z");
  const own = Date.parse("2026-12-29T01:00:00Z");

  it("ends when the scanned prices do, if that is sooner", () => {
    expect(nextBoardChange(own, "2026-12-28T19:01:13Z", now)).toBe(Date.parse("2026-12-28T19:01:13Z"));
  });

  it("keeps the server's own time when scanned prices are missing, over or later", () => {
    for (const until of [null, undefined, "2026-12-28T17:00:00Z", "2026-12-29T02:00:00Z"]) {
      expect(nextBoardChange(own, until, now)).toBe(own);
    }
  });
});
