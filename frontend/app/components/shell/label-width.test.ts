import { describe, expect, it } from "vitest";
import { columnsFor, twoLineWidth } from "./label-width";

const perLetter = (text: string) => [...text].length * 10;

describe("twoLineWidth", () => {
  it("splits at the space, hyphen or hidden break that gives the narrowest two lines", () => {
    expect(twoLineWidth("Luca Arbor planner", perLetter)).toBe(100);
    expect(twoLineWidth("Nachbar-Planer", perLetter)).toBe(80);
    expect(twoLineWidth("デイリー\u200bトラッカー", perLetter)).toBe(50);
  });

  it("keeps a single word whole", () => {
    expect(twoLineWidth("Herstellungsrechner", perLetter)).toBe(190);
  });

  it("splits Thai between words", () => {
    expect(twoLineWidth("ตัวค้นหาของขวัญ", perLetter)).toBeLessThan(perLetter("ตัวค้นหาของขวัญ"));
  });
});

describe("columnsFor", () => {
  it("shows four columns on a phone and seven in a wide menu when the names fit", () => {
    expect(columnsFor(340, 80)).toBe(4);
    expect(columnsFor(620, 80)).toBe(7);
  });

  it("drops columns until the widest name fits its tile", () => {
    for (const widest of [90, 108, 130, 400]) {
      const columns = columnsFor(340, widest);
      expect(columns === 1 || 340 / columns >= widest, String(widest)).toBe(true);
    }
    expect(columnsFor(310, 108)).toBe(2);
  });
});
