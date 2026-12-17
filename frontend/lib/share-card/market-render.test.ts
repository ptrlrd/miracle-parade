import { describe, expect, it } from "vitest";
import { codeUnits, starCodeSize } from "./market-render";

const LONGEST = "A".repeat(24);

const SLOTS = [
  { name: "wide", width: 300, largest: 34, smallest: 11, spacing: 3 },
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
      expect(size * codeUnits(LONGEST) + slot.spacing * LONGEST.length).toBeLessThanOrEqual(slot.width);
    });
  }

  it("never goes below the smallest size", () => {
    expect(starCodeSize("X".repeat(60), 300, 34, 11, 3)).toBe(11);
  });
});

const WIDE_CODES = ["USA-GKC7XEXM", "ASIA-WWWWWWWWWW", "THM-MMMMMMMMMM", "EUR-1111111111", "USA-WWWWWWWWWW", "EUR-8888888888", "USA-0000000000", "EUR-9999999999"];

describe("starCodeSize with the widest glyphs", () => {
  for (const slot of SLOTS) {
    for (const code of WIDE_CODES) {
      it(`fits ${code} within ${slot.width}px on the ${slot.name} passport`, () => {
        const size = starCodeSize(code, slot.width, slot.largest, slot.smallest, slot.spacing);
        expect(size * codeUnits(code) + slot.spacing * code.length).toBeLessThanOrEqual(slot.width);
      });
    }
  }

  it("returns the smallest size for a 24 character legacy code made of wide letters", () => {
    expect(starCodeSize("W".repeat(24), 300, 34, 11, 3)).toBe(11);
  });

  it("shrinks the production code below the largest size in the narrow column", () => {
    expect(starCodeSize("USA-GKC7XEXM", 300, 34, 14, 3)).toBeLessThan(33);
  });

  it("measures every digit at the bundled font's advance width of 0.6 em", () => {
    for (const digit of "0123456789") expect(codeUnits(digit)).toBeCloseTo(0.6, 5);
  });

  it("measures the widest letter wider than a digit", () => {
    expect(codeUnits("W")).toBeGreaterThan(codeUnits("M"));
    expect(codeUnits("M")).toBeGreaterThan(codeUnits("1"));
  });
});
