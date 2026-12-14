import { describe, expect, it } from "vitest";
import type { DataCell, DataTable } from "./data-tables";
import { arborGlance } from "./luca-arbor-glance";

const luca = (qty: number) => [{ qty, name: { eng: "Luca", ita: "Lua" } }];
const node = (eng: string, qty: number, ita?: string): Record<string, DataCell> => ({
  node: ita ? { eng, ita } : { eng },
  cost: luca(qty),
});

const TRUNK = [
  node("Beach", 0),
  node("Farming Feature", 20),
  node("Farm Plots", 20),
  node("Weather", 35),
  node("Farm Plots", 20),
  node("Luca: Dragonstone Reef", 20, "Lua: Barriera Dragopietra"),
  node("Luca Fruit Slot", 20),
  node("Neighbor Capacity", 20),
  node("Farm Plots", 20),
  node("Neighbor Capacity", 25),
  node("Luca Fruit Slot", 50),
  node("Lucasprout", 25),
  node("Weather", 20),
  node("Meteor Shower", 20),
  node("Farm Plots", 20),
  node("Surprise: Title", 50),
  node("Luca Fruit Slot", 25),
];

const PAIRS = [
  node("Luca: Starlined Meadows", 20),
  node("Luca: Starbloom Meadows", 20),
  node("Ecology: Hexian Flower Tree", 20),
  node("Ecology: Taffean Flower Tree", 20),
  node("Luca: Starbloom Meadows", 40),
  node("Luca: Starlined Meadows", 40),
];

const TABLE: DataTable = {
  title: { eng: "Luca Arbor" },
  sections: [
    { id: "nodes", title: { eng: "Nodes" }, columns: [], rows: [...TRUNK, ...PAIRS] },
    {
      id: "level-rewards",
      title: { eng: "Rewards" },
      columns: [],
      rows: [
        { level: 2, reward: [{ qty: 10, name: { eng: "Lucasprout" } }] },
        { level: 3, reward: [{ qty: 30, name: { eng: "Lucasprout" } }, { qty: 5, name: { eng: "Dough" } }] },
      ],
    },
  ],
};

describe("Luca Arbor at a glance", () => {
  const glance = arborGlance(TABLE, "eng");

  it("counts one level per galaxy pair and sums what a single planet spends", () => {
    expect(glance?.levels).toBe(TRUNK.length + 3);
    const trunk = 0 + 20 + 20 + 35 + 20 + 20 + 20 + 20 + 20 + 25 + 50 + 25 + 20 + 20 + 20 + 50 + 25;
    expect(glance?.luca).toBe(trunk + 20 + 20 + 40);
  });

  it("totals farm plots, Neighbor slots, fruit slots and Lucasprouts", () => {
    expect(glance?.farmPlots).toBe(4 * 5);
    expect(glance?.neighborSlots).toBe(2);
    expect(glance?.fruitSlots).toBe(3 + 3);
    expect(glance?.lucasprouts).toBe(40);
  });

  it("groups repeated nodes by kind with their level numbers", () => {
    const plots = glance?.groups.find((group) => group.key === "Farm Plots");
    expect(plots?.steps.map((step) => step.level)).toEqual([3, 6, 10, 17]);
    const fruits = glance?.groups.find((group) => group.kind === "fruit");
    expect(fruits?.steps).toEqual([
      { level: 4, names: ["Starlined Meadows", "Starbloom Meadows"] },
      { level: 7, names: ["Dragonstone Reef"] },
      { level: 20, names: ["Starbloom Meadows", "Starlined Meadows"] },
    ]);
    const trees = glance?.groups.find((group) => group.kind === "ecology");
    expect(trees?.steps).toEqual([{ level: 14, names: ["Hexian Flower Tree", "Taffean Flower Tree"] }]);
  });

  it("shows names in the reader's language", () => {
    const fruits = arborGlance(TABLE, "ita")?.groups.find((group) => group.kind === "fruit");
    expect(fruits?.steps.find((step) => step.level === 7)?.names).toEqual(["Barriera Dragopietra"]);
    expect(arborGlance(TABLE, "ita")?.currency).toBe("Lua");
  });

  it("returns nothing without a table", () => {
    expect(arborGlance(null, "eng")).toBeNull();
  });
});
