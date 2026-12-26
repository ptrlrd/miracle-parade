import { describe, expect, it } from "vitest";
import { depositsNeeded, readNeed } from "@/lib/ore-yield";

describe("how many deposits to break", () => {
  it("counts every hit and rounds up", () => {
    expect(depositsNeeded(10, { chance: 24, hits: 5 })).toBe(9);
    expect(depositsNeeded(10, { chance: 100, hits: 5 })).toBe(2);
    expect(depositsNeeded(10, { chance: 25, hits: 1 })).toBe(40);
    expect(depositsNeeded(10, { chance: 100, hits: 5, perHit: 2 })).toBe(1);
  });

  it("does not add one for a rounding error", () => {
    expect(depositsNeeded(6, { chance: 24, hits: 5 })).toBe(5);
    expect(depositsNeeded(999, { chance: 55.5, hits: 5 })).toBe(360);
  });

  it("asks for a number when it is empty or zero and caps at 999", () => {
    expect(readNeed("").need).toBeNull();
    expect(readNeed("0").need).toBeNull();
    expect(readNeed("1500")).toEqual({ text: "999", need: 999 });
    expect(readNeed("a12")).toEqual({ text: "12", need: 12 });
  });
});
