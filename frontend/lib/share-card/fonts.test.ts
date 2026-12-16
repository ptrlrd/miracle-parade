import { afterEach, describe, expect, it, vi } from "vitest";
import { glyphFonts, glyphFontNames } from "./fonts";
import { nameFit } from "./market-render";

describe("glyph fonts for player names", () => {
  it("needs nothing for Latin names", () => {
    expect(glyphFontNames("Starlight Ñandú")).toEqual([]);
  });

  it("picks the script of the name", () => {
    expect(glyphFontNames("ほしのひかり")).toEqual(["Noto Sans JP"]);
    expect(glyphFontNames("별빛마을")).toEqual(["Noto Sans KR"]);
    expect(glyphFontNames("สตาร์ไลท์")).toEqual(["Noto Sans Thai"]);
    expect(glyphFontNames("星光小镇")).toEqual(["Noto Sans SC"]);
    expect(glyphFontNames("Звёздочка")).toEqual(["Noto Sans"]);
    expect(glyphFontNames("星のひかり")).toEqual(["Noto Sans JP"]);
  });

  it("covers a name that mixes scripts", () => {
    expect(glyphFontNames("Mochi ほし สตาร์")).toEqual(["Noto Sans JP", "Noto Sans Thai"]);
  });
});

describe("glyph font loading", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("gives no fonts and does not throw when the fetch fails", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    expect(await glyphFonts("ほしのひかり 2")).toEqual([]);
  });

  it("gives no fonts when the font service refuses", async () => {
    vi.stubGlobal("fetch", async () => new Response("no", { status: 500 }));
    expect(await glyphFonts("สตาร์ไลท์")).toEqual([]);
  });

  it("skips the network for Latin names", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(await glyphFonts("Mochi")).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("name fitting", () => {
  it("keeps short names large and shrinks long ones", () => {
    expect(nameFit("Mochi", 316, 54, 34)).toEqual({ size: 54, lines: 1 });
    const long = nameFit("Starlight Hollow Gard", 316, 54, 34);
    expect(long.size).toBeLessThan(54);
  });

  it("wraps to two lines before going too small", () => {
    expect(nameFit("N".repeat(24), 316, 54, 34).lines).toBe(2);
  });

  it("counts wide letters as wide", () => {
    expect(nameFit("星光小镇的园丁", 316, 54, 34).size).toBeLessThan(nameFit("Mochi", 316, 54, 34).size);
  });
});
