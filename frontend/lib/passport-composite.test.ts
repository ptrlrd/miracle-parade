import { describe, expect, it } from "vitest";
import { MARKET_CARD_SIZE } from "@/lib/share-card/market-render";
import { portraitRect } from "./passport-composite";

describe("portraitRect", () => {
  it("keeps the portrait ratio of the character picture on both shapes", () => {
    for (const rect of [portraitRect("wide", false), portraitRect("tall", false)]) {
      expect(rect.width / rect.height).toBeCloseTo(5 / 7, 1);
    }
  });

  it("shortens the wide frame when the hobby strip is on the card", () => {
    expect(portraitRect("wide", true).height).toBe(portraitRect("wide", false).height - 20);
  });

  it("sits inside each card", () => {
    for (const format of ["wide", "tall"] as const) {
      const { width, height } = MARKET_CARD_SIZE[format];
      const rect = portraitRect(format, true);
      expect(rect.x + rect.width).toBeLessThan(width / 2);
      expect(rect.y + rect.height).toBeLessThan(height);
    }
  });
});
