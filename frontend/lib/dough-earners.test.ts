import { describe, expect, it } from "vitest";
import type { CreatureSketch } from "@/lib/creature-index";
import type { DataTable } from "@/lib/data-tables";
import { doughTracks, gradeRanges, topSellers } from "@/lib/dough-earners";

const creature = (id: string, category: CreatureSketch["category"], price: number, no: number) =>
  ({ id, category, price, no }) as CreatureSketch;
const table = (id: string, rows: DataTable["sections"][number]["rows"]): DataTable => ({
  title: {},
  sections: [{ id, title: {}, columns: [], rows }],
});
const item = (eng: string) => ({ name: { eng } });

describe("what sells for the most", () => {
  it("lists the five best paid in each group and leaves out unpriced ones", () => {
    const fish = [10, 220, 30, 220, 50, 60].map((price, at) => creature(`fish-${at}`, "fish", price, at));
    expect(topSellers([...fish, creature("bug", "bug", -1, 9), creature("crab", "critter", 5, 10)])).toEqual([
      { category: "fish", ids: ["fish-1", "fish-3", "fish-5", "fish-4", "fish-2"] },
      { category: "critter", ids: ["crab"] },
    ]);
  });

  it("gives crop prices as one range per grade", () => {
    const row = (grade: string, sell: number) => ({ grade: { eng: grade }, sell });
    const grades = table("tomato", [row("Radiant Crown", 540), row("Regular", 24), row("Regular", 12), row("Plump", 50)]);
    expect(gradeRanges(grades, "eng")).toEqual([
      { grade: "Regular", low: 12, high: 24 },
      { grade: "Radiant Crown", low: 540, high: 540 },
    ]);
  });

  it("names each Neighbor whose track gives Dough once", () => {
    const rows = [
      { neighbor: [item("Heyu")], reward: [item("Dough")] },
      { neighbor: [item("Heyu")], reward: [item("Dough")] },
      { neighbor: [item("Rebella")], reward: [item("Lucasprout")] },
    ];
    expect(doughTracks(table("neighbor-keepsakes", rows), "eng")).toEqual(["Heyu"]);
  });
});
