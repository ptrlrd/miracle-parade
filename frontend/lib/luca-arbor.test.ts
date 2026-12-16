import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import {
  EMPTY_ARBOR,
  GALAXY_LEVELS,
  arborCurrency,
  arborHighlights,
  buildArborData,
  buildArborLevels,
  buildArborNodes,
  clampReached,
  daysFor,
  highlightsAhead,
  joinOptionNames,
  parseArborState,
  planTo,
  resolveGoal,
  type ArborNode,
} from "./luca-arbor";

const cost = (qty: number) => [{ qty, name: { eng: "Sap", deu: "Saft" } }];

const TABLE: DataTable = {
  title: { eng: "Tree" },
  sections: [
    {
      id: "nodes",
      title: { eng: "Nodes" },
      columns: [],
      rows: [
        { node: { eng: "Shore" }, milestone: { eng: "Shore opens" } },
        { node: { eng: "Plots", deu: "Beete" }, milestone: { eng: "More plots" }, cost: cost(20) },
        { node: { eng: "Rain" }, cost: cost(35) },
        { cost: cost(99) },
      ],
    },
    { id: "houses", title: { eng: "Houses" }, columns: [], rows: [{ node: { eng: "Hut" } }] },
  ],
};

function trunk(count: number): ArborNode[] {
  return Array.from({ length: count }, (_, at) => ({
    name: at % 2 === 0 ? "Plots" : `Step ${at + 1}`,
    cost: 20,
    ...(at % 2 === 0 ? { milestone: "More plots" } : at % 5 === 0 ? { milestone: `Big ${at + 1}` } : {}),
  }));
}

const PAIRS: ArborNode[] = [
  { name: "Meadow A", cost: 20 },
  { name: "Meadow B", cost: 20 },
  { name: "Tree A", cost: 25, milestone: "Tree A grows" },
  { name: "Tree B", cost: 25, milestone: "Tree B grows" },
  { name: "Meadow B", cost: 40 },
  { name: "Meadow A", cost: 40 },
];

describe("reading the table", () => {
  it("reads nodes in order with their cost and milestone", () => {
    expect(buildArborNodes(TABLE, "eng")).toEqual([
      { name: "Shore", milestone: "Shore opens", cost: 0 },
      { name: "Plots", milestone: "More plots", cost: 20 },
      { name: "Rain", cost: 35 },
    ]);
    expect(buildArborNodes(TABLE, "deu")[1].name).toBe("Beete");
  });

  it("names the currency and survives a missing table", () => {
    expect(arborCurrency(TABLE, "deu")).toBe("Saft");
    expect(buildArborData(null, "eng")).toEqual({ levels: [], currency: null });
  });
});

describe("levels", () => {
  it("keeps a short list in table order", () => {
    const levels = buildArborLevels(buildArborNodes(TABLE, "eng"));
    expect(levels.map((level) => [level.level, level.options[0].name, level.cost])).toEqual([
      [1, "Shore", 0],
      [2, "Plots", 20],
      [3, "Rain", 35],
    ]);
  });

  it("places the galaxy versions at the levels players count", () => {
    const levels = buildArborLevels([...trunk(37), ...PAIRS]);
    expect(levels).toHaveLength(40);
    expect(levels.map((level) => level.level)).toEqual(Array.from({ length: 40 }, (_, at) => at + 1));
    for (const [at, level] of GALAXY_LEVELS.entries()) {
      expect(levels[level - 1].options).toEqual(PAIRS.slice(at * 2, at * 2 + 2));
    }
    expect(levels[3].cost).toBe(20);
    expect(levels[19].cost).toBe(40);
    expect(levels[2].options[0].name).toBe("Plots");
    expect(levels[4].options[0].name).toBe("Step 4");
    expect(levels[39].options[0].name).toBe("Plots");
  });

  it("appends versions a short trunk never reaches", () => {
    const levels = buildArborLevels([...trunk(2), ...PAIRS]);
    expect(levels.map((level) => level.options.length)).toEqual([1, 1, 2, 2, 2]);
  });
});

describe("planning", () => {
  const levels = buildArborLevels([...trunk(37), ...PAIRS]);
  const highlights = arborHighlights(levels);

  it("lists rare milestones and leaves out routine ones", () => {
    expect(highlights.map((each) => each.key)).toEqual(["Step 6", "Tree A|Tree B", "Step 16", "Step 26", "Step 36"]);
    expect(highlights[1].levels.map((level) => level.level)).toEqual([14]);
  });

  it("drops highlights already reached", () => {
    expect(highlightsAhead(highlights, 14).map((each) => each.key)).toEqual(["Step 16", "Step 26", "Step 36"]);
    expect(highlightsAhead(highlights, 40)).toEqual([]);
  });

  it("sums the cost of every level up to the goal", () => {
    const plan = planTo(levels, 2, 5);
    expect(plan.steps.map((step) => [step.level.level, step.total])).toEqual([
      [3, 20],
      [4, 40],
      [5, 60],
    ]);
    expect(plan.luca).toBe(60);
    expect(planTo(levels, 5, 5)).toEqual({ steps: [], luca: 0 });
    expect(planTo(levels, 5, null).luca).toBe(0);
  });

  it("picks the next highlight when no goal is saved or the goal is behind", () => {
    expect(resolveGoal(EMPTY_ARBOR, levels, highlights)).toBe(7);
    expect(resolveGoal({ reached: 10, goal: 8, perDay: null }, levels, highlights)).toBe(14);
    expect(resolveGoal({ reached: 10, goal: 30, perDay: null }, levels, highlights)).toBe(30);
    expect(resolveGoal({ reached: 39, goal: null, perDay: null }, levels, highlights)).toBe(40);
    expect(resolveGoal({ reached: 40, goal: null, perDay: null }, levels, highlights)).toBeNull();
  });

  it("turns Luca a day into days", () => {
    expect(daysFor(100, 30)).toBe(4);
    expect(daysFor(0, 30)).toBe(0);
    expect(daysFor(100, null)).toBeNull();
    expect(daysFor(100, 0)).toBeNull();
  });
});

describe("saved progress", () => {
  it("reads what was saved and ignores anything broken", () => {
    expect(parseArborState('{"reached":12,"goal":23,"perDay":15}')).toEqual({
      reached: 12,
      goal: 23,
      perDay: 15,
    });
    expect(parseArborState('{"reached":-3,"goal":"x","perDay":0}')).toEqual(EMPTY_ARBOR);
    expect(parseArborState("not json")).toEqual(EMPTY_ARBOR);
    expect(parseArborState(null)).toEqual(EMPTY_ARBOR);
  });

  it("keeps the reached level inside the tree", () => {
    const levels = buildArborLevels(trunk(5));
    expect(clampReached(99, levels)).toBe(5);
    expect(clampReached(0, levels)).toBe(1);
    expect(clampReached(3, [])).toBe(1);
  });
});

describe("joinOptionNames", () => {
  it("states a shared prefix and a shared last word once", () => {
    expect(
      joinOptionNames(["Luca: Starlined Meadows", "Luca: Starbloom Meadows"], " or "),
    ).toBe("Luca: Starlined or Starbloom Meadows");
  });

  it("keeps names whole when nothing is shared", () => {
    expect(joinOptionNames(["Ecology: Ponds", "Weather: Rain"], " or ")).toBe("Ecology: Ponds or Weather: Rain");
  });

  it("does not strip a word that would leave a name empty", () => {
    expect(joinOptionNames(["Meadows", "Starbloom Meadows"], " or ")).toBe("Meadows or Starbloom Meadows");
  });

  it("passes a single name through", () => {
    expect(joinOptionNames(["Luca: Roots", "Luca: Roots"], " or ")).toBe("Luca: Roots");
  });
});
