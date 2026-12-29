import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Locale } from "@/i18n/locales";
import { measureWith, readFontMetrics } from "./font-metrics";
import { fitTitle, sceneEdge, sideEdge, type FittedTitle, type TitleLayout } from "./title-fit";

const file = readFileSync(join(__dirname, "..", "..", "public", "fonts", "card", "fraunces-600.ttf"));
const FRAUNCES = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
const measure = measureWith([FRAUNCES]);

const LONG: [TitleLayout, Locale, string][] = [
  ["side", "eng", "Miracle Feast Stew"],
  ["side", "eng", "Golden Daikabutomaru Statue"],
  ["side", "deu", "Rosen-Latte-Preppy-Kleid"],
  ["side", "deu", "Himmelsbambusstrauch"],
  ["side", "rus", "Школьная форма «Розовое латте»"],
  ["side", "rus", "Карта идей: Астронавигационная карта «Гавань света»"],
  ["side", "jpn", "ロールアップTシャツ（アイリスパープル）"],
  ["side", "kor", "카에룰라투스대왕실잠자리"],
  ["side", "vie", "Cửa Hàng Loomix"],
  ["scene", "eng", "Waterwheel Islet"],
  ["scene", "eng", "Medowlyn’s Handmade Plushie Shop"],
  ["scene", "fra", "Comment faire pousser des cultures parangon et des récoltes ultimes"],
  ["scene", "tha", "วิธีปลดล็อกการปรับภูมิประเทศ"],
];

function overflow(layout: TitleLayout, fitted: FittedTitle): number[] {
  return fitted.lines.map((line, at) => {
    const top = fitted.top + at * fitted.lineHeight;
    const bottom = top + fitted.lineHeight;
    const edge =
      layout === "side" ? Math.min(sideEdge(top), sideEdge(bottom)) : sceneEdge(top + fitted.lineHeight * 0.2, fitted.horizon);
    return fitted.left + measure(line) * fitted.size - edge;
  });
}

describe("font metrics", () => {
  it("reads real advances and does not invent missing letters", () => {
    const metrics = readFontMetrics(FRAUNCES)!;
    expect(metrics.advance("M".codePointAt(0)!)!).toBeGreaterThan(metrics.advance("i".codePointAt(0)!)! * 2);
    expect(metrics.advance("ế".codePointAt(0)!)).toBeGreaterThan(0.3);
    expect(metrics.advance("Ж".codePointAt(0)!)).toBeNull();
    expect(metrics.advance("学".codePointAt(0)!)).toBeNull();
  });

  it("refuses bytes that are not a font", () => {
    expect(readFontMetrics(new ArrayBuffer(8))).toBeNull();
  });
});

describe("title fitting", () => {
  it.each(LONG)("keeps a %s title in %s inside the night area: %s", (layout, locale, title) => {
    const fitted = fitTitle(layout, title, locale, [FRAUNCES]);
    expect(fitted.lines.length).toBeGreaterThan(0);
    for (const past of overflow(layout, fitted)) expect(past).toBeLessThan(0);
    expect(fitted.lines.join("").replace(/[\s-]/g, "")).toBe(title.replace(/[\s-]/g, ""));
    expect(fitted.top).toBeGreaterThanOrEqual(30);
    expect(fitted.top + fitted.lines.length * fitted.lineHeight).toBeLessThanOrEqual(layout === "side" ? 500 : 580);
  });

  it("shrinks as names grow", () => {
    const sizes = ["Mobai", "Starberry", "Miracle Feast Stew", "Golden Daikabutomaru Statue"].map(
      (title) => fitTitle("side", title, "eng", [FRAUNCES]).size,
    );
    expect(sizes).toEqual([...sizes].sort((one, other) => other - one));
    expect(sizes[0]).toBeGreaterThan(sizes[3]);
  });

  it("breaks a name at its hyphens, never before closing punctuation", () => {
    expect(fitTitle("side", "Rosen-Latte-Preppy-Kleid", "deu", [FRAUNCES]).lines).toEqual(["Rosen-Latte-", "Preppy-Kleid"]);
    const lines = fitTitle("side", "ロールアップTシャツ（アイリスパープル）", "jpn", [FRAUNCES]).lines;
    for (const line of lines) expect(line).not.toMatch(/^[）ーッャ]|（$/);
  });

  it("cuts a name with an ellipsis only when nothing else fits", () => {
    const fitted = fitTitle("side", "Donaudampfschifffahrtsgesellschaft ".repeat(20), "eng", [FRAUNCES]);
    expect(fitted.lines.at(-1)).toMatch(/…$/);
    for (const past of overflow("side", fitted)) expect(past).toBeLessThan(0);
  });
});
