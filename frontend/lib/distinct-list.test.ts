import { describe, expect, it } from "vitest";
import { distinctList } from "@/lib/distinct-list";

describe("distinctList", () => {
  it("drops an entry the game lists twice and keeps the order", () => {
    expect(distinctList("Spreading Joy II, Spreading Joy II")).toBe("Spreading Joy II");
    expect(distinctList("Power I, Joy I, Power I")).toBe("Power I, Joy I");
  });

  it("leaves a list without repeats and a single value as they are", () => {
    expect(distinctList("Power I, Joy I")).toBe("Power I, Joy I");
    expect(distinctList("Quality")).toBe("Quality");
    expect(distinctList("")).toBe("");
  });
});
