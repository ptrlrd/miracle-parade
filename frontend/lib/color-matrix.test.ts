import { describe, expect, it } from "vitest";
import { englishName, indexPairs, pairKey, pairState, uniqueKeys } from "./color-matrix";

describe("color matrix", () => {
  it("reads the English name as the key and ignores other locales", () => {
    expect(englishName({ eng: " Red ", jpn: "赤色" })).toBe("Red");
    expect(englishName({ jpn: "赤色" })).toBe("");
    expect(englishName(undefined)).toBe("");
  });

  it("keys a pair the same way in both orders", () => {
    expect(pairKey("Red", "Teal")).toBe(pairKey("Teal", "Red"));
  });

  it("finds a pair from either flower and leaves unrecorded pairs out", () => {
    const index = indexPairs([
      { a: "Red", b: "Teal", value: "White" },
      { a: "Pink", b: "Pink", value: "Never" },
      { a: "", b: "Blue", value: "Never" },
    ]);
    expect(index.get(pairKey("Teal", "Red"))).toBe("White");
    expect(index.get(pairKey("Red", "Pink"))).toBeUndefined();
    expect(index.has(pairKey("Pink", "Pink"))).toBe(false);
    expect(index.size).toBe(1);
  });

  it("keeps the first recorded result when a pair repeats", () => {
    const index = indexPairs([
      { a: "Red", b: "Blue", value: "Purple" },
      { a: "Blue", b: "Red", value: "Black" },
    ]);
    expect(index.get(pairKey("Red", "Blue"))).toBe("Purple");
  });

  it("merges color lists in first-seen order without duplicates", () => {
    expect(uniqueKeys(["White", "Red"], ["Red", "Pink"], ["", "Black"])).toEqual([
      "White",
      "Red",
      "Pink",
      "Black",
    ]);
  });

  it("tells the diagonal, a recorded pair and a missing pair apart", () => {
    const index = indexPairs([{ a: "Red", b: "Teal", value: "White" }]);
    expect(pairState(index, "Red", "Red")).toEqual({ kind: "same" });
    expect(pairState(index, "Teal", "Red")).toEqual({ kind: "pair", value: "White" });
    expect(pairState(index, "Red", "Blue")).toEqual({ kind: "missing" });
  });
});

describe("hostile names", () => {
  it("returns an empty name for values that are not text", () => {
    expect(englishName({ eng: 5 } as never)).toBe("");
    expect(englishName({ eng: ["Red"] } as never)).toBe("");
    expect(englishName({ eng: null } as never)).toBe("");
  });
});
