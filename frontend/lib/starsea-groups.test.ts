import { describe, expect, it } from "vitest";
import { gridOf, skillGrid, type GroupSource } from "@/lib/starsea-groups";

const named = (eng: string, local: string) => ({ eng, jpn: local });

const creatures: GroupSource = {
  columns: [
    { key: "galaxy", label: "Galaxy", type: "text" },
    { key: "category", label: "Category", type: "text" },
    { key: "creature", label: "Creature", type: "items" },
  ],
  rows: [
    ["Hexia", "Fish", [{ name: "Koi" }]],
    ["Taffeh", "Fish", [{ name: "Pacu" }]],
    ["Hexia", "Fish", [{ name: "Carp" }]],
    ["Hexia", "Insects", [{ name: "Moth" }]],
  ],
  source: {
    rows: [
      { galaxy: named("Hexia", "H"), category: named("Fish", "F") },
      { galaxy: named("Taffeh", "T"), category: named("Fish", "F") },
      { galaxy: named("Hexia", "H"), category: named("Fish", "F") },
      { galaxy: named("Hexia", "H"), category: named("Insects", "I") },
    ],
  },
};

describe("gridOf", () => {
  it("lays creatures out by category and galaxy", () => {
    const grid = gridOf(creatures, "galaxy", "category", "creature");
    expect(grid.across.map((entry) => entry.key)).toEqual(["Hexia", "Taffeh"]);
    expect(grid.down.map((entry) => entry.key)).toEqual(["Fish", "Insects"]);
    expect(grid.items("Fish", "Hexia").map((item) => item.name)).toEqual(["Koi", "Carp"]);
    expect(grid.items("Insects", "Taffeh")).toEqual([]);
  });
});

const companions: GroupSource = {
  columns: [
    { key: "neighbor", label: "Neighbor", type: "items" },
    { key: "mining", label: "Mining", type: "text" },
    { key: "fishing", label: "Fishing", type: "text" },
  ],
  rows: [
    [[{ name: "Manna" }], "Expert", null],
    [[{ name: "Frostia" }], "Weak", "Expert"],
  ],
  source: {
    rows: [
      { mining: named("Expert", "E") },
      { mining: named("Weak", "W"), fishing: named("Expert", "E") },
    ],
  },
};

describe("skillGrid", () => {
  it("lists neighbors by skill and level", () => {
    const grid = skillGrid(companions, ["mining", "fishing"], "neighbor");
    expect(grid.across.map((entry) => entry.key)).toEqual(["Expert", "Weak"]);
    expect(grid.down.map((entry) => entry.label)).toEqual(["Mining", "Fishing"]);
    expect(grid.items("mining", "Expert").map((item) => item.name)).toEqual(["Manna"]);
    expect(grid.items("fishing", "Expert").map((item) => item.name)).toEqual(["Frostia"]);
    expect(grid.items("fishing", "Weak")).toEqual([]);
  });
});
