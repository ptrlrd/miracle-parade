import { afterEach, describe, expect, it, vi } from "vitest";

const order: string[] = [];

vi.mock("./passport-backgrounds", async (original) => ({
  ...(await original<typeof import("./passport-backgrounds")>()),
  paintBackground: (id: string) => order.push(`paint:${id}`),
}));

import { FIGURE_SAMPLE, PHOTO_RATIO, PHOTO_SIZE, composePhoto, hasCharacter, hasFigure } from "./passport-photo";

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

describe("checking a captured figure", () => {
  function sampled(alpha: (at: number, total: number) => number) {
    const total = FIGURE_SAMPLE.width * FIGURE_SAMPLE.height;
    const data = new Uint8ClampedArray(total * 4);
    for (let at = 0; at < total; at += 1) data[at * 4 + 3] = alpha(at, total);
    const context = { drawImage: () => undefined, getImageData: () => ({ data }) };
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    vi.stubGlobal(
      "Image",
      class {
        onload: () => void = () => undefined;
        set src(_: string) {
          queueMicrotask(() => this.onload());
        }
      },
    );
  }

  it("rejects a frame with nothing drawn in it", async () => {
    sampled(() => 0);
    expect(await hasFigure("blank.png")).toBe(false);
  });

  it("rejects a frame with only faint specks", async () => {
    sampled((at) => (at % 2 === 0 ? 10 : 0));
    expect(await hasFigure("specks.png")).toBe(false);
  });

  it("accepts a frame where the character covers part of it", async () => {
    sampled((at, total) => (at < total * 0.3 ? 255 : 0));
    expect(await hasFigure("figure.png")).toBe(true);
  });

  it("rejects a frame that covers too little", async () => {
    sampled((at, total) => (at < total * 0.02 ? 255 : 0));
    expect(await hasFigure("sliver.png")).toBe(false);
  });
});
