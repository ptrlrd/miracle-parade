import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARBOR_STORAGE_KEY } from "@/app/components/tools/luca-arbor-store";
import { EMPTY_ARBOR, parseArborState } from "./luca-arbor";
import {
  arborKind,
  groupArborRows,
  matchesFilter,
  previewLevels,
  remainingTotals,
  type ArborViewOption,
  type ArborViewRow,
} from "./luca-arbor-view";

const option = (name: string, qty: number): ArborViewOption => ({
  name,
  kind: arborKind(name),
  milestone: "",
  cost: [{ name: "Luca", qty }],
});

const rows: ArborViewRow[] = [
  { level: 1, option: option("Beach", 0), reward: [] },
  { level: 2, option: option("Farm Plots", 20), reward: [{ name: "Lucasprout", qty: 10 }] },
  { level: 3, option: option("Luca: Starlined Meadows", 20), reward: [] },
  { level: 3, option: option("Luca: Starbloom Meadows", 40), reward: [] },
  { level: 4, option: option("Weather", 35), reward: [] },
];

describe("groupArborRows", () => {
  it("folds galaxy pairs into one level with both options", () => {
    const levels = groupArborRows(rows);
    expect(levels.map((level) => level.level)).toEqual([1, 2, 3, 4]);
    expect(levels[2].options).toHaveLength(2);
    expect(levels[1].reward[0].qty).toBe(10);
  });
});

describe("remainingTotals", () => {
  it("adds the priciest option of each level still to grow, by currency", () => {
    const levels = groupArborRows(rows);
    expect(remainingTotals(levels, 1)).toEqual([{ name: "Luca", qty: 20 + 40 + 35 }]);
    expect(remainingTotals(levels, 3)).toEqual([{ name: "Luca", qty: 35 }]);
    expect(remainingTotals(levels, 4)).toEqual([]);
  });
});

describe("list filter and preview", () => {
  const numbers = Array.from({ length: 40 }, (_, at) => at + 1);
  it("filters by reached level", () => {
    expect(matchesFilter(5, 5, "done")).toBe(true);
    expect(matchesFilter(6, 5, "done")).toBe(false);
    expect(matchesFilter(6, 5, "remaining")).toBe(true);
    expect(matchesFilter(1, 5, "remaining")).toBe(false);
  });
  it("previews the next ten remaining levels with the current one", () => {
    const shown = previewLevels(numbers, 12, "all", false);
    expect([...shown]).toEqual(Array.from({ length: 11 }, (_, at) => 12 + at));
    expect(previewLevels(numbers, 12, "remaining", false).size).toBe(10);
    expect([...previewLevels(numbers, 12, "done", false)]).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(previewLevels(numbers, 12, "all", true).size).toBe(40);
  });
});

describe("saved state stays compatible", () => {
  it("keeps the storage key", () => {
    expect(ARBOR_STORAGE_KEY).toBe("mp-luca-arbor");
  });
  it("loads the state written before the redesign", () => {
    expect(parseArborState('{"reached":12,"goal":20,"perDay":150}')).toEqual({ reached: 12, goal: 20, perDay: 150 });
    expect(parseArborState('{"reached":7}')).toEqual({ reached: 7, goal: null, perDay: null });
    expect(parseArborState("not json")).toEqual(EMPTY_ARBOR);
  });
  it("keeps the old table anchor for shared links", () => {
    const list = readFileSync(new URL("../app/components/tools/LucaArborList.tsx", import.meta.url), "utf8");
    expect(list).toContain('id="luca-arbor-nodes"');
  });
});
