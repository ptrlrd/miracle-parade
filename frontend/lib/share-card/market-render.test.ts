import { describe, expect, it } from "vitest";
import { starCodeSize } from "./market-render";

const LONGEST = "A".repeat(24);

const SLOTS = [
  { name: "wide", width: 296, largest: 34, smallest: 14, spacing: 3 },
  { name: "tall", width: 520, largest: 46, smallest: 18, spacing: 4 },
  { name: "minimal", width: 480, largest: 80, smallest: 18, spacing: 3 },
];

describe("starCodeSize", () => {
  for (const slot of SLOTS) {
    it(`keeps a short code at the largest size on the ${slot.name} passport`, () => {
      expect(starCodeSize("AB12", slot.width, slot.largest, slot.smallest, slot.spacing)).toBe(slot.largest);
    });

    it(`fits a 24 character code on one line on the ${slot.name} passport`, () => {
      const size = starCodeSize(LONGEST, slot.width, slot.largest, slot.smallest, slot.spacing);
      expect(size * 0.66 * LONGEST.length + slot.spacing * LONGEST.length).toBeLessThanOrEqual(slot.width);
    });
  }

  it("never goes below the smallest size", () => {
    expect(starCodeSize("X".repeat(60), 296, 34, 14, 3)).toBe(14);
  });
});
