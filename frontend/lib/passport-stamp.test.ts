import { describe, expect, it } from "vitest";
import { passportStamp } from "./passport-stamp";

describe("passportStamp", () => {
  it("stays the same for the same details and changes when one changes", () => {
    const base = passportStamp(["Mochi", "AB-12", "neighbor.yuzu", true]);
    expect(passportStamp(["Mochi", "AB-12", "neighbor.yuzu", true])).toBe(base);
    expect(passportStamp(["Mochi Moon", "AB-12", "neighbor.yuzu", true])).not.toBe(base);
    expect(passportStamp(["Mochi", "AB-12", "neighbor.yuzu", false])).not.toBe(base);
  });

  it("changes when the card theme changes", () => {
    const parts = [0, true, "", "passport", "wide"];
    expect(passportStamp([...parts, "classic"])).not.toBe(passportStamp([...parts, "sunset"]));
  });

  it("is short and safe in an address", () => {
    expect(passportStamp(["a b/c?d", null, undefined])).toMatch(/^[0-9a-z]{1,8}$/);
  });
});
