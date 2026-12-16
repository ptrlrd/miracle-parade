import { describe, expect, it } from "vitest";
import { PHOTO_RATIO, PHOTO_SIZE, hasCharacter } from "./passport-photo";

describe("passport photo", () => {
  it("captures at the shape of the frame and at least twice its largest drawn size", () => {
    expect(PHOTO_SIZE.width / PHOTO_SIZE.height).toBeCloseTo(PHOTO_RATIO.width / PHOTO_RATIO.height, 3);
    expect(PHOTO_SIZE.width).toBeGreaterThanOrEqual(2 * 293);
    expect(PHOTO_SIZE.height).toBeGreaterThanOrEqual(2 * 410);
  });

  it("offers the booth only for a dressed character", () => {
    expect(hasCharacter(null)).toBe(false);
    expect(hasCharacter({ pieces: {} })).toBe(false);
    expect(hasCharacter({ pieces: { top: 40 } })).toBe(true);
    expect(hasCharacter({ pieces: {}, skin: "2" } as { pieces: Record<string, number> })).toBe(true);
  });
});
