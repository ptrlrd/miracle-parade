import { describe, expect, it } from "vitest";
import { REPEATED_ON_ENTRY } from "@/lib/repeated-on-entry";

describe("tables an entry page leaves out because a dedicated block shows them", () => {
  it("pins the exact list so a merge cannot flip it", () => {
    expect([...REPEATED_ON_ENTRY].sort()).toEqual([
      "creature-sizes",
      "creature-trivia",
      "furniture-dyeing",
      "galaxy-comparison",
    ]);
  });

  it("never hides what a Neighbor page lists itself", () => {
    for (const key of ["quests", "neighbor-planner", "neighbor-keepsakes", "neighbor-routines", "neighbor-homes", "bond-levels"]) {
      expect(REPEATED_ON_ENTRY.has(key)).toBe(false);
    }
  });
});
