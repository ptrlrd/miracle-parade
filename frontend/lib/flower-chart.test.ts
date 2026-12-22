import { describe, expect, it } from "vitest";
import type { BreedingPair } from "./flower-breeding";
import { colorDepths, crossStep, flowLayout, parentPair } from "./flower-chart";

const COLORS = [
  { key: "white", seed: true },
  { key: "yellow", seed: true },
  { key: "teal", seed: true },
  { key: "spare", seed: true },
  { key: "golden", seed: false },
  { key: "mauve", seed: false },
  { key: "black", seed: false },
  { key: "orphan", seed: false },
];

const PAIRS: BreedingPair[] = [
  { a: "white", b: "yellow", result: "golden" },
  { a: "teal", b: "teal", result: "mauve" },
  { a: "mauve", b: "mauve", result: "black" },
];

describe("colorDepths and crossStep", () => {
  it("counts the steps a color needs from seeds", () => {
    const depth = colorDepths(COLORS, PAIRS);
    expect(depth.get("white")).toBe(0);
    expect(depth.get("golden")).toBe(1);
    expect(depth.get("black")).toBe(2);
    expect(depth.has("orphan")).toBe(false);
    expect(crossStep(depth, "mauve", "mauve")).toBe(2);
    expect(crossStep(depth, "mauve", "missing")).toBeNull();
  });
});

describe("parentPair", () => {
  it("returns the cross that makes a color at its own step", () => {
    const depth = colorDepths(COLORS, PAIRS);
    expect(parentPair("black", depth, PAIRS)).toEqual({ a: "mauve", b: "mauve", result: "black" });
    expect(parentPair("white", depth, PAIRS)).toBeUndefined();
  });
});

describe("flowLayout", () => {
  it("puts base colors first and marks the ones no cross uses", () => {
    const layout = flowLayout(COLORS, PAIRS);
    expect(layout.base.map((entry) => [entry.color.key, entry.quiet])).toEqual([
      ["white", false],
      ["yellow", false],
      ["teal", false],
      ["spare", true],
    ]);
  });

  it("gives each color one column by its step and keeps its parents", () => {
    const layout = flowLayout(COLORS, PAIRS);
    expect(layout.steps.map((column) => column.step)).toEqual([1, 2]);
    expect(layout.steps[0].cards.map((card) => card.color.key)).toEqual(["golden", "mauve"]);
    expect(layout.steps[1].cards.map((card) => card.color.key)).toEqual(["black"]);
    expect(layout.steps[1].cards[0].pair).toEqual({ a: "mauve", b: "mauve", result: "black" });
  });

  it("collects bred colors with no known cross", () => {
    expect(flowLayout(COLORS, PAIRS).unrouted.map((color) => color.key)).toEqual(["orphan"]);
  });

  it("shows only base colors when a species has no pairs", () => {
    const layout = flowLayout(COLORS, []);
    expect(layout.steps).toEqual([]);
    expect(layout.unrouted).toEqual([]);
    expect(layout.base.every((entry) => !entry.quiet)).toBe(true);
  });
});
