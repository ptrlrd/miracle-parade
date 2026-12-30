import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({ Link: () => null, usePathname: () => "/", useRouter: () => ({}) }));

import { shownAmount, wholeDigits } from "./calculator-parts";

describe("what a number box shows", () => {
  it("shows the number itself when nothing is being typed", () => {
    expect(shownAmount(null, 4, 0)).toBe("4");
  });

  it("shows what was typed while it is the number, empty, or still below the least", () => {
    expect(shownAmount("7", 7, 0)).toBe("7");
    expect(shownAmount("", 3, 0)).toBe("");
    expect(shownAmount("1", 12, 5)).toBe("1");
  });

  it("shows the number once it was capped or changed from elsewhere", () => {
    expect(shownAmount("45", 11, 0)).toBe("11");
    expect(shownAmount("12", 0, 0)).toBe("0");
  });
});

describe("what a number box takes from typing", () => {
  it("keeps whole numbers as typed", () => {
    expect(wholeDigits("7")).toBe("7");
    expect(wholeDigits(" 12")).toBe("12");
    expect(wholeDigits("")).toBe("");
  });

  it("stops at the first character that is not a digit instead of gluing the rest on", () => {
    expect(wholeDigits("3.7")).toBe("3");
    expect(wholeDigits("3,7")).toBe("3");
    expect(wholeDigits("1e5")).toBe("1");
    expect(wholeDigits("4 5")).toBe("4");
  });

  it("takes nothing from a negative number or from words", () => {
    expect(wholeDigits("-5")).toBe("");
    expect(wholeDigits("+5")).toBe("");
    expect(wholeDigits("abc")).toBe("");
  });
});
