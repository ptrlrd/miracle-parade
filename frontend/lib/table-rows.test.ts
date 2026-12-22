import { describe, expect, it } from "vitest";
import { bareNumber, isPair, phoneLead } from "./table-rows";

describe("two-column rows", () => {
  it("only a table of exactly two columns is a pair", () => {
    expect(isPair(2)).toBe(true);
    expect(isPair(1)).toBe(false);
    expect(isPair(3)).toBe(false);
  });
});

describe("numeric row titles", () => {
  it("finds a bare number in a cell", () => {
    expect(bareNumber("3")).toBe("3");
    expect(bareNumber(12)).toBe("12");
    expect(bareNumber(" 4 ")).toBe("4");
    expect(bareNumber("Level 3")).toBeNull();
    expect(bareNumber(null)).toBeNull();
  });

  it("prefixes a bare number with the game's unit", () => {
    expect(phoneLead("3", "Reaches Bond level", (value) => `Lv ${value}`)).toBe("Lv 3");
  });

  it("falls back to the column header", () => {
    expect(phoneLead("2", "Stage")).toBe("Stage 2");
    expect(phoneLead(3, "Stars")).toBe("Stars 3");
  });

  it("leaves text titles and unlabeled columns alone", () => {
    expect(phoneLead("Familiar Face", "Stage")).toBeNull();
    expect(phoneLead("3", "")).toBeNull();
  });
});
