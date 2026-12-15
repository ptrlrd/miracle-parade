import { describe, expect, it } from "vitest";
import type { MarketBoardData } from "@/lib/editor-api";
import { marketStatus } from "./market-data";

const board = (crops: number, shop: number) =>
  ({
    crops: Array.from({ length: crops }, () => ({})),
    shop: Array.from({ length: shop }, () => ({})),
  }) as unknown as MarketBoardData;

describe("marketStatus", () => {
  it("falls back when nothing is posted or the board cannot be reached", () => {
    expect(marketStatus(null)).toBe("unreachable");
    expect(marketStatus(board(0, 0))).toBe("empty");
  });

  it("shows the market when crops or shop items are posted", () => {
    expect(marketStatus(board(1, 0))).toBe("posted");
    expect(marketStatus(board(0, 2))).toBe("posted");
  });
});
