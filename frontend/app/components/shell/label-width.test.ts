import { describe, expect, it } from "vitest";
import { wideLabel } from "./label-width";

describe("wideLabel", () => {
  it("leaves a label alone when it fits a quarter of a phone menu on two lines", () => {
    for (const label of ["Achievements", "What's out right now", "Luca Arbor planner", "家具セット", "ตัวค้นหาของขวัญ"]) {
      expect(wideLabel(label), label).toBeUndefined();
    }
  });

  it("asks for room when a word or half the label is too long for that", () => {
    for (const label of ["Herstellungsrechner", "Планировщик соседей", "Что доступно прямо сейчас", "ご近所さんプランナー"]) {
      expect(wideLabel(label), label).toBeDefined();
    }
  });
});
