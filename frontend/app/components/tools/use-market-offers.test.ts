import { describe, expect, it } from "vitest";
import { nextBoardChange } from "@/lib/market-board";
import type { PlanetOffer } from "./MarketParts";
import { shownOffers, withPage } from "./use-market-offers";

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

describe("the offers of an open sheet", () => {
  const until = (moment: string) => ({ source: "partner" as const, until: moment });
  const old = { ...offer("USA-AAAA1111", 40), ...until("2026-12-28T13:00:00Z") };
  const fresh = { ...offer("USA-BBBB2222", 30), ...until("2026-12-28T21:00:00Z") };
  const board = { offers: [old, fresh], planets: 5000 };
  const now = Date.parse("2026-12-28T12:00:00Z");

  it("are the board's rows until the server answers, also after a failure", () => {
    expect(shownOffers(null, board, now)).toEqual(board);
    expect(shownOffers({ answered: false, offers: [], planets: 0 }, board, now)).toEqual(board);
  });

  it("are none when the server answers that nobody has it", () => {
    expect(shownOffers({ answered: true, offers: [], planets: 0 }, board, now)).toEqual({ offers: [], planets: 0 });
  });

  it("leave at their end, whether the board or the server sent them", () => {
    const later = Date.parse("2026-12-28T13:00:00Z");
    expect(shownOffers(null, board, later)).toEqual({ offers: [fresh], planets: 4999 });
    expect(shownOffers({ answered: true, offers: [old], planets: 5000 }, board, later)).toEqual({
      offers: [],
      planets: 0,
    });
  });
});

describe("the countdown of the board", () => {
  const now = Date.parse("2026-12-28T18:00:00Z");
  const own = Date.parse("2026-12-29T01:00:00Z");

  it("ends when the partner says, sooner or later than our own clock", () => {
    for (const until of ["2026-12-28T19:01:13Z", "2026-12-29T01:01:00Z"]) {
      expect(nextBoardChange(own, until, now)).toBe(Date.parse(until));
    }
  });

  it("uses our own clock only without current scanned prices", () => {
    for (const until of [null, undefined, "2026-12-28T17:00:00Z"]) {
      expect(nextBoardChange(own, until, now)).toBe(own);
    }
  });
});
