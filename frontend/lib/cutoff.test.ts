import { describe, expect, it } from "vitest";
import { groupShares, isCut } from "@/lib/cutoff";

describe("how much of a list shows at first", () => {
  it("shows everything when only two more are left", () => {
    expect(isCut(10, 8)).toBe(false);
    expect(isCut(11, 8)).toBe(true);
  });

  it("gives each group one row and the largest group the spare one", () => {
    expect(groupShares([18, 5, 4, 3, 2, 2, 1], 8)).toEqual([2, 1, 1, 1, 1, 1, 1]);
  });

  it("fills up small groups before asking for more", () => {
    expect(groupShares([20, 1], 8)).toEqual([7, 1]);
  });

  it("shows whole groups when the total is close to the cutoff", () => {
    expect(groupShares([6, 4], 8)).toEqual([6, 4]);
  });

  it("never hides a whole group when there are more groups than rows", () => {
    expect(groupShares([2, 2, 2, 2, 2, 2, 2, 2, 2], 8)).toEqual(Array(9).fill(1));
  });
});
