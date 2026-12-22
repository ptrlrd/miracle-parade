import { describe, expect, it } from "vitest";
import {
  clampMemoNumber,
  gateAhead,
  keysUpTo,
  memoMatches,
  splitMemoBlocks,
} from "./memo-blocks";

const rows = (count: number, gates: number[] = []) =>
  Array.from({ length: count }, (_, at) => ({
    at: at + 1,
    gate: gates.includes(at + 1),
  }));

describe("splitMemoBlocks", () => {
  it("starts a new block at every gate", () => {
    const blocks = splitMemoBlocks(rows(20, [8, 16]), (row) => row.gate, 25);
    expect(blocks.map((block) => block.map((row) => row.at))).toEqual([
      [1, 2, 3, 4, 5, 6, 7],
      [8, 9, 10, 11, 12, 13, 14, 15],
      [16, 17, 18, 19, 20],
    ]);
  });

  it("chunks long runs into blocks of the given size", () => {
    const blocks = splitMemoBlocks(rows(60), (row) => row.gate, 25);
    expect(blocks.map((block) => block.length)).toEqual([25, 25, 10]);
    expect(blocks[1][0].at).toBe(26);
  });

  it("returns no blocks for no rows", () => {
    expect(splitMemoBlocks([], () => false)).toEqual([]);
  });
});

describe("gateAhead", () => {
  const steps = [
    { number: 7 },
    { number: 8, gate: "go home" },
    { number: 9 },
    { number: 16, gate: "go home" },
  ];

  it("finds the gate when the next Memo is the gate or just before it", () => {
    expect(gateAhead(steps, 8)?.number).toBe(8);
    expect(gateAhead(steps, 7)?.number).toBe(8);
    expect(gateAhead(steps, 6)?.number).toBe(8);
  });

  it("ignores gates that are passed or far away", () => {
    expect(gateAhead(steps, 9)).toBeUndefined();
    expect(gateAhead(steps, 5)).toBeUndefined();
  });
});

describe("keysUpTo", () => {
  it("returns the Memo and every one before it", () => {
    const steps = [1, 2, 3, 4].map((number) => ({ key: `k${number}`, number }));
    expect(keysUpTo(steps, 3)).toEqual(["k1", "k2", "k3"]);
  });
});

describe("memoMatches", () => {
  const step = {
    title: "Friendship Flower",
    number: 29,
    neighbors: [{ name: "Msafiri" }],
  };

  it("matches a title part, a number and a Neighbor name", () => {
    expect(memoMatches(step, "flower")).toBe(true);
    expect(memoMatches(step, "29")).toBe(true);
    expect(memoMatches(step, "#29")).toBe(true);
    expect(memoMatches(step, "msaf")).toBe(true);
  });

  it("does not match other numbers or names", () => {
    expect(memoMatches(step, "2")).toBe(false);
    expect(memoMatches(step, "trixie")).toBe(false);
  });

  it("matches everything for an empty search", () => {
    expect(memoMatches(step, "")).toBe(true);
  });
});

describe("clampMemoNumber", () => {
  it("keeps a number in range", () => {
    expect(clampMemoNumber("150", 277)).toBe(150);
    expect(clampMemoNumber("900", 277)).toBe(277);
  });

  it("rejects empty and non-positive input", () => {
    expect(clampMemoNumber("", 277)).toBeNull();
    expect(clampMemoNumber("0", 277)).toBeNull();
    expect(clampMemoNumber("-4", 277)).toBeNull();
  });
});
