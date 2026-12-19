import { afterEach, describe, expect, it, vi } from "vitest";

const order: string[] = [];

vi.mock("./passport-backgrounds", async (original) => ({
  ...(await original<typeof import("./passport-backgrounds")>()),
  paintBackground: (id: string) => order.push(`paint:${id}`),
}));

import { PHOTO_RATIO, PHOTO_SIZE, composePhoto, hasCharacter } from "./passport-photo";

afterEach(() => {
  vi.unstubAllGlobals();
  order.length = 0;
});

describe("composing the photo", () => {
  it("paints the chosen background before drawing the figure", async () => {
    const context = { drawImage: () => order.push("figure") };
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => context,
      toBlob: (done: (blob: Blob) => void) => done(new Blob(["x"], { type: "image/webp" })),
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    vi.stubGlobal(
      "Image",
      class {
        onload: () => void = () => undefined;
        set src(_: string) {
          queueMicrotask(() => this.onload());
        }
      },
    );
    await composePhoto("figure.png", "meadow");
    expect(order).toEqual(["paint:meadow", "figure"]);
    expect(canvas.width).toBe(PHOTO_SIZE.width);
    expect(canvas.height).toBe(PHOTO_SIZE.height);
  });
});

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
