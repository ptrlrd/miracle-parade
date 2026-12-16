import { describe, expect, it } from "vitest";
import { starCodeSize } from "./market-render";

describe("starCodeSize", () => {
  it("keeps short codes large", () => {
    expect(starCodeSize("ABCD-1234")).toBeGreaterThanOrEqual(80);
  });

  it("shrinks longer codes so they stay on one line", () => {
    const widths = ["ABCD-1234", "BUNDLE17-D", "ABCDEFGHIJKLMN"].map((code) => starCodeSize(code) * 0.6 * code.length);
    for (const width of widths) expect(width).toBeLessThanOrEqual(480);
  });

  it("never goes below a readable size", () => {
    expect(starCodeSize("X".repeat(60))).toBe(28);
  });
});
