import { describe, expect, it } from "vitest";
import { yieldGap } from "./yield-steps";

const step = (one: number, two: number, three: number) => ({ points: 0, one, two, three });

describe("chances of a yield step", () => {
  it("reports what the listed chances leave open", () => {
    expect(yieldGap([step(100, 0, 0), step(85, 10, 5), step(65, 20, 5)])).toEqual({ total: 90, rest: 10 });
  });

  it("reports nothing when every step adds up, or when a step has no full set of numbers", () => {
    expect(yieldGap([step(100, 0, 0), step(65, 20, 15)])).toBeNull();
    expect(yieldGap([{ points: 0, one: 65 }])).toBeNull();
    expect(yieldGap([])).toBeNull();
  });
});
