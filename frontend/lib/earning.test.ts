import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { mingleRange, oneTimeMilestones } from "@/lib/earning";

const pays = (name: string, qty: number) => [{ qty, name: { eng: name } }];
const table: DataTable = {
  title: {},
  sections: [
    { id: "mingle", title: {}, columns: [], rows: [{ reward: pays("Bazaar Jelly", 10) }, { reward: pays("Bazaar Jelly", 5) }, { reward: pays("Footprint", 99) }] },
    {
      id: "bazaar-first-rewards",
      title: {},
      columns: [],
      rows: [
        { count: 4, reward: pays("Hat-Trick Magic Ticket", 3) },
        { count: 2, reward: pays("Hat-Trick Magic Ticket", 2) },
        { count: 3, reward: pays("Bazaar Jelly", 5) },
      ],
    },
  ],
};

describe("what Bazaar tasks pay", () => {
  it("reads the range for one currency and ignores the others", () => {
    expect(mingleRange(table, "Bazaar Jelly")).toEqual({ min: 5, max: 10 });
    expect(mingleRange(table, "Yarn")).toBeNull();
    expect(mingleRange(null, "Bazaar Jelly")).toBeNull();
  });

  it("lists the milestones of one currency from the first to the last", () => {
    expect(oneTimeMilestones(table, "Hat-Trick Magic Ticket")).toEqual([
      { count: 2, amount: 2 },
      { count: 4, amount: 3 },
    ]);
    expect(oneTimeMilestones(null, "Bazaar Jelly")).toEqual([]);
  });
});
