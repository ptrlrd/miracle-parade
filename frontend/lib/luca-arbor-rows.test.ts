import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import { arborNodeTarget, arborRows } from "./luca-arbor-rows";

const luca = (qty: number) => [{ qty, name: { eng: "Luca", deu: "Luca" } }];

function node(english: string, qty: number, milestone?: string) {
  return {
    node: { eng: english },
    cost: luca(qty),
    ...(milestone ? { milestone: { eng: milestone } } : {}),
  };
}

const TABLE: DataTable = {
  title: { eng: "Tree" },
  sections: [
    {
      id: "nodes",
      title: { eng: "Nodes" },
      columns: [],
      rows: [
        node("Beach", 0),
        node("Weather", 35),
        node("Luca Fruit Slot", 20),
        node("Luca: Starlined Meadows", 20),
        node("Luca: Starbloom Meadows", 20),
        node("Ecology: Hexian Flower Tree", 20),
        node("Ecology: Taffean Flower Tree", 20),
        node("Luca: Starbloom Meadows", 40),
        node("Luca: Starlined Meadows", 40),
      ],
    },
    {
      id: "level-rewards",
      title: { eng: "Rewards" },
      columns: [],
      rows: [
        { level: 2, reward: [{ qty: 10, name: { eng: "Lucasprout" } }] },
        { level: 3, reward: [{ qty: 50, name: { eng: "Lucasprout" } }] },
      ],
    },
  ],
};

describe("luca arbor rows", () => {
  it("gives each node its level and that level's reward", () => {
    const rows = arborRows(TABLE, "eng");
    expect(rows).toHaveLength(9);
    expect(rows[0]).toMatchObject({ level: 1, english: "Beach", reward: [] });
    expect(rows[1]).toMatchObject({ level: 2, english: "Weather" });
    expect(rows[1].reward[0].qty).toBe(10);
    expect(rows[2].level).toBe(3);
    expect(rows[2].reward[0].qty).toBe(50);
  });

  it("puts galaxy versions of a node on the same level", () => {
    const rows = arborRows(TABLE, "eng");
    const levels = rows.map((row) => row.level);
    expect(new Set(levels).size).toBeLessThan(levels.length);
  });

  it("returns nothing without a table", () => {
    expect(arborRows(null, "eng")).toEqual([]);
  });

  it("finds a page or entity for the nodes that unlock one", () => {
    expect(arborNodeTarget("Weather")).toEqual({ kind: "page", href: "/guides/weather-and-snow" });
    expect(arborNodeTarget("Ecology: Hexian Flower Tree")).toEqual({
      kind: "forage",
      englishName: "Hexian Flower Tree",
    });
    expect(arborNodeTarget("Lucasprout")).toEqual({ kind: "currency", englishName: "Lucasprout" });
    expect(arborNodeTarget("Luca: Dragonstone Reef")?.kind).toBe("page");
    expect(arborNodeTarget("Beach")).toBeNull();
  });
});
