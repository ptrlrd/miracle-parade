import { describe, expect, it, vi } from "vitest";
import { ApiError, type MarketOffersPage } from "@/lib/editor-api";
import { nextBoardChange } from "@/lib/market-board";
import type { PlanetOffer } from "./MarketParts";
import { askTwice, pagesAfter, sheetKey, shownOffers, withPage, type Pages } from "./use-market-offers";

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

const answer = (codes: string[], changes: Partial<MarketOffersPage> = {}) =>
  ({
    offers: codes.map((code) => offer(code, 40)),
    planets: 900,
    next: null,
    complete: true,
    ...changes,
  }) as MarketOffersPage;

describe("a sheet that stays open", () => {
  const end = "2026-12-28T19:00:00Z";
  const key = sheetKey("europe", "corn", "0.0", end);
  const first = pagesAfter(null, key, 0, answer(["EUR-AAAA1111"], { next: 25 }), false);

  it("keeps every loaded page until prices change, a manual refresh or another item", () => {
    const both = pagesAfter(first, key, 25, answer(["EUR-BBBB2222"]), false);
    expect(both.offers.map((each) => each.starCode)).toEqual(["EUR-AAAA1111", "EUR-BBBB2222"]);
    expect(sheetKey("europe", "corn", "0.0", end)).toBe(both.key);
    const starts = [
      sheetKey("europe", "corn", "1.0", end),
      sheetKey("europe", "corn", "0.0", "2026-12-29T03:00:00Z"),
      sheetKey("europe", "rice", "0.0", end),
      sheetKey("asia", "corn", "0.0", end),
    ];
    expect(new Set([both.key, ...starts]).size).toBe(5);
    expect(pagesAfter(both, starts[0], 0, answer(["EUR-CCCC3333"]), false).offers).toHaveLength(1);
  });

  it("keeps its rows when the next page fails", () => {
    const failed = pagesAfter(first, key, 25, null, false);
    expect([failed.offers, failed.next, failed.state]).toEqual([first.offers, 25, "failed"]);
  });

  it("keeps the button of a manual retry until that retry is over", () => {
    const pressed: Pages = { ...pagesAfter(null, key, 0, null, false), state: "loading", retrying: true };
    const between = pagesAfter(pressed, key, 0, answer([], { complete: false }), true);
    expect([between.state, between.retrying]).toEqual(["loading", true]);
    const over = [answer(["EUR-AAAA1111"]), answer([], { complete: false }), null].map((page) =>
      pagesAfter(between, key, 0, page, false),
    );
    expect(over.map((each) => [each.state, each.retrying])).toEqual([
      ["ready", false],
      ["failed", false],
      ["failed", false],
    ]);
  });
});

describe("a list that does not load at once", () => {
  async function run(...answers: (MarketOffersPage | Error)[]) {
    const states: string[] = [];
    let held: Pages | null = null;
    const pause = vi.fn(async () => undefined);
    const ask = vi.fn(async () => {
      const next = answers.shift();
      if (next === undefined || next instanceof Error) throw next;
      return next;
    });
    await askTwice(
      ask,
      (page, mayRetry) => {
        held = pagesAfter(held, "key", 0, page, mayRetry);
        states.push(held.state);
      },
      pause,
    );
    return { states, asked: ask.mock.calls.length, pauses: pause.mock.calls.length };
  }
  const missing = answer([], { complete: false });

  it("is asked for once more by itself before the page says it failed", async () => {
    for (const failure of [missing, new TypeError("offline"), new ApiError(502, "down")]) {
      expect(await run(failure, answer(["EUR-AAAA1111"]))).toEqual({
        states: ["loading", "ready"],
        asked: 2,
        pauses: 1,
      });
      expect(await run(failure, failure)).toEqual({ states: ["loading", "failed"], asked: 2, pauses: 1 });
    }
  });

  it("is not asked for again after an answer or a refusal", async () => {
    expect(await run(answer(["EUR-AAAA1111"]))).toEqual({ states: ["ready"], asked: 1, pauses: 0 });
    expect(await run(new ApiError(429, "slow"))).toEqual({ states: ["failed"], asked: 1, pauses: 0 });
  });

  it("is left alone once the sheet is closed", async () => {
    let open = true;
    const ask = vi.fn(async () => missing);
    const close = async () => {
      open = false;
    };
    await askTwice(ask, () => undefined, close, () => open);
    expect(ask).toHaveBeenCalledTimes(1);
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
