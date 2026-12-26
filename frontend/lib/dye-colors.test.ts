import { describe, expect, it } from "vitest";
import { dyeAreas, dyeParts, hasDyeCode } from "./dye-colors";

describe("dye colors in a detail row", () => {
  it("reads one shared palette and the starting color of each area by its place in it", () => {
    const parts = dyeParts(
      "2 dye areas, each with the same 3 colors: #7A945D, #DAA46D, #5F4738. Starting colors by area: 1: #7A945D, 2: #5F4738.",
    );
    expect(parts).toEqual([
      { text: "2 dye areas, each with the same 3 colors:" },
      {
        colors: [
          { code: "#7A945D", n: 1, count: 3 },
          { code: "#DAA46D", n: 2, count: 3 },
          { code: "#5F4738", n: 3, count: 3 },
        ],
      },
      { text: "Starting colors by area:" },
      { label: "1:", colors: [{ code: "#7A945D", n: 1, count: 1 }] },
      { label: "2:", colors: [{ code: "#5F4738", n: 3, count: 1 }] },
    ]);
  });

  it("numbers a starting color within its own area's palette", () => {
    const parts = dyeParts("Area 1: #111111, #222222 (starts #222222). Area 2: #222222, #333333 (starts #222222).");
    const starts = parts.flatMap((part) => ("colors" in part && part.colors.length === 1 ? part.colors : []));
    expect(starts.map((color) => color.n)).toEqual([2, 1]);
  });

  it("gives each area its own palette with its starting color marked", () => {
    const areas = dyeAreas(
      "2 dye areas. Area 1: #111111, #222222 (starts #222222). Area 2: #333333, #222222 (starts #333333).",
    );
    expect(areas).toEqual([
      { n: 1, colors: [{ code: "#111111", start: false }, { code: "#222222", start: true }] },
      { n: 2, colors: [{ code: "#333333", start: true }, { code: "#222222", start: false }] },
    ]);
  });

  it("repeats a shared palette for each area with that area's own starting color", () => {
    const areas = dyeAreas("2 dye areas, each with the same 2 colors: #111111, #222222. Starting colors by area: 1: #111111, 2: #222222.");
    expect(areas.map((area) => [area.n, area.colors.map((color) => color.start)])).toEqual([
      [1, [true, false]],
      [2, [false, true]],
    ]);
  });

  it("finds no areas in text without a palette", () => {
    expect(dyeAreas("Dyeable")).toEqual([]);
  });

  it("does not number a color outside the palette and never leaves a code in the text", () => {
    const parts = dyeParts("Starts #abcdef.");
    expect(parts).toEqual([{ label: "Starts", colors: [{ code: "#abcdef", n: null, count: 1 }] }]);
  });

  it("leaves other text with a number sign alone", () => {
    expect(hasDyeCode("Fragrant Flowerbox #1")).toBe(false);
    expect(hasDyeCode("Ticket #12345678")).toBe(false);
  });
});
