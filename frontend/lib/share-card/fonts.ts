import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Locale } from "@/i18n/locales";

export interface CardFont {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 500 | 600 | 700 | 800 | 900;
  style: "normal";
}

interface FontSpec {
  name: string;
  weight: CardFont["weight"];
  file?: string;
}

export const HEADING_FONT = "Baloo 2";
export const TEXT_FONT = "Nunito";
export const TITLE_FONT = "Fraunces";
export const TITLE_SCRIPT_FONT = "Title script";
export const TITLE_WEIGHT = 600;

const BASE_FONTS: FontSpec[] = [
  { name: HEADING_FONT, weight: 800, file: "baloo2-800.ttf" },
  { name: TEXT_FONT, weight: 700, file: "nunito-700.ttf" },
  { name: TEXT_FONT, weight: 800, file: "nunito-800.ttf" },
];

export const SCRIPT_FONTS: Partial<Record<Locale, string>> = {
  jpn: "Zen Maru Gothic",
  chs: "Noto Sans SC",
  cht: "Noto Sans TC",
  kor: "Noto Sans KR",
  tha: "Noto Sans Thai",
};

export const TITLE_SCRIPT_FONTS: Partial<Record<Locale, string>> = {
  rus: "Noto Serif",
  jpn: "Noto Serif JP",
  chs: "Noto Serif SC",
  cht: "Noto Serif TC",
  kor: "Noto Serif KR",
  tha: "Noto Serif Thai",
};

const SCRIPT_WEIGHTS: CardFont["weight"][] = [700, 900];
const FETCH_TIMEOUT_MS = 10_000;
const BUNDLED_FONTS_DIR = join(process.cwd(), "public", "fonts", "card");
const RETRY_AFTER_MS = 5 * 60 * 1000;
const SUBSET_CACHE_SIZE = 48;
const CSS_URL = /src:\s*url\(([^)]+)\)\s*format\('(?:truetype|opentype)'\)/;

export function fontCssUrl(name: string, weight: number, text?: string): string {
  const family = `${name.replace(/ /g, "+")}:wght@${weight}`;
  const subset = text ? `&text=${encodeURIComponent(text)}` : "";
  return `https://fonts.googleapis.com/css2?family=${family}${subset}`;
}

export function glyphsToSubset(text: string): string {
  const unique = new Set([...text].filter((char) => char.codePointAt(0)! > 0x2af));
  return [...unique].sort().join("");
}

async function fetchFont(spec: FontSpec, text?: string, timeout = FETCH_TIMEOUT_MS): Promise<CardFont> {
  const css = await fetch(fontCssUrl(spec.name, spec.weight, text), {
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  if (!css.ok) throw new Error(`Font CSS ${spec.name} answered ${css.status}`);
  const source = CSS_URL.exec(await css.text())?.[1];
  if (!source) throw new Error(`Font CSS ${spec.name} has no TrueType source`);
  const file = await fetch(source.replace(/^['"]|['"]$/g, ""), {
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  if (!file.ok) throw new Error(`Font ${spec.name} answered ${file.status}`);
  return { name: spec.name, weight: spec.weight, style: "normal", data: await file.arrayBuffer() };
}

async function readBundledFont(spec: FontSpec): Promise<CardFont> {
  if (!spec.file) throw new Error(`No bundled file for ${spec.name}`);
  const bytes = await readFile(join(BUNDLED_FONTS_DIR, spec.file));
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return { name: spec.name, weight: spec.weight, style: "normal", data };
}

function loadBaseFont(spec: FontSpec): Promise<CardFont> {
  return readBundledFont(spec).catch(() => fetchFont(spec));
}

let baseFonts: { at: number; fonts: Promise<CardFont[]> } | null = null;

function loadBaseFonts(): Promise<CardFont[]> {
  const stale = baseFonts && Date.now() - baseFonts.at > RETRY_AFTER_MS;
  if (!baseFonts || stale) {
    const fonts = Promise.allSettled(BASE_FONTS.map((spec) => loadBaseFont(spec))).then((results) => {
      const loaded = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
      if (loaded.length === BASE_FONTS.length) baseFonts = { at: Infinity, fonts: Promise.resolve(loaded) };
      return loaded;
    });
    baseFonts = { at: Date.now(), fonts };
  }
  return baseFonts.fonts;
}

const subsets = new Map<string, Promise<CardFont | null>>();

function loadSubset(
  name: string,
  weight: CardFont["weight"],
  text: string,
  timeout = FETCH_TIMEOUT_MS,
): Promise<CardFont | null> {
  const key = `${name}|${weight}|${text}`;
  const known = subsets.get(key);
  if (known) {
    subsets.delete(key);
    subsets.set(key, known);
    return known;
  }
  const loading = fetchFont({ name, weight }, text, timeout).catch(() => {
    subsets.delete(key);
    return null;
  });
  subsets.set(key, loading);
  while (subsets.size > SUBSET_CACHE_SIZE) subsets.delete(subsets.keys().next().value!);
  return loading;
}

export async function cardFonts(
  locale: Locale,
  text: string,
): Promise<{ fonts: CardFont[]; scriptReady: boolean; baseReady: boolean }> {
  const script = SCRIPT_FONTS[locale];
  const glyphs = script ? glyphsToSubset(text) : "";
  const [base, extra] = await Promise.all([
    loadBaseFonts(),
    script && glyphs
      ? Promise.all(SCRIPT_WEIGHTS.map((weight) => loadSubset(script, weight, glyphs)))
      : Promise.resolve([]),
  ]);
  const scriptFonts = extra.filter((font): font is CardFont => font !== null);
  return {
    fonts: [...base, ...scriptFonts],
    scriptReady: !script || !glyphs || scriptFonts.length === SCRIPT_WEIGHTS.length,
    baseReady: base.length === BASE_FONTS.length,
  };
}

let titleFont: Promise<CardFont> | null = null;

function loadTitleFont(): Promise<CardFont> {
  titleFont ??= readBundledFont({ name: TITLE_FONT, weight: TITLE_WEIGHT, file: "fraunces-600.ttf" });
  titleFont.catch(() => {
    titleFont = null;
  });
  return titleFont;
}

export async function titleFonts(locale: Locale, text: string): Promise<{ fonts: CardFont[]; ready: boolean }> {
  const script = TITLE_SCRIPT_FONTS[locale];
  const glyphs = script ? glyphsToSubset(text) : "";
  const [base, extra] = await Promise.all([
    loadTitleFont(),
    script && glyphs ? loadSubset(script, TITLE_WEIGHT, glyphs) : null,
  ]);
  return {
    fonts: extra ? [base, { ...extra, name: TITLE_SCRIPT_FONT }] : [base],
    ready: !script || !glyphs || extra !== null,
  };
}

const GLYPH_TIMEOUT_MS = 4000;
const GLYPH_WEIGHT = 700;
const GLYPH_FALLBACK_FONT = "Noto Sans";

const GLYPH_SCRIPTS: { font: string; test: RegExp }[] = [
  { font: "Noto Sans JP", test: /[\u3040-\u30ff\u31f0-\u31ff\uff66-\uff9f]/u },
  { font: "Noto Sans KR", test: /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/u },
  { font: "Noto Sans Thai", test: /[\u0e00-\u0e7f]/u },
  { font: "Noto Sans Arabic", test: /[\u0600-\u06ff\u0750-\u077f]/u },
  { font: "Noto Sans Hebrew", test: /[\u0590-\u05ff]/u },
  { font: "Noto Sans Devanagari", test: /[\u0900-\u097f]/u },
];
const EUROPEAN = /[\u0370-\u03ff\u0400-\u052f\u1e00-\u1fff]/u;
const HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;

export const GLYPH_FAMILIES = [...GLYPH_SCRIPTS.map((script) => script.font), "Noto Sans SC", GLYPH_FALLBACK_FONT];

export function glyphFontNames(text: string): string[] {
  const glyphs = glyphsToSubset(text);
  if (!glyphs) return [];
  const names = GLYPH_SCRIPTS.filter((script) => script.test.test(glyphs)).map((script) => script.font);
  const kana = names.includes("Noto Sans JP");
  const korean = names.includes("Noto Sans KR");
  if (HAN.test(glyphs) && !kana && !korean) names.push("Noto Sans SC");
  if (EUROPEAN.test(glyphs)) names.push(GLYPH_FALLBACK_FONT);
  return names;
}

export async function glyphFonts(text: string): Promise<CardFont[]> {
  const glyphs = glyphsToSubset(text);
  const loaded = await Promise.all(
    glyphFontNames(text).map((name) => loadSubset(name, GLYPH_WEIGHT, glyphs, GLYPH_TIMEOUT_MS)),
  );
  return loaded.filter((font): font is CardFont => font !== null);
}
