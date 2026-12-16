import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { BAR_COLOR } from "./site";
import { CARD_TOKENS } from "./share-card/palette";

const ROOT = join(__dirname, "..");
const PALETTE =
  /(?<![\w-])(?:[a-z-]+:)*(?:text|bg|border(?:-[trblxyse])?|from|to|via|ring|fill|stroke|placeholder|divide|outline|shadow|decoration|accent|caret)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|gray|slate|zinc|neutral|stone|black|white)(?:-\d{2,3})(?:\/\d{1,3})?(?![\w-])/g;
const BLACK_WHITE =
  /(?<![\w-])(?:[a-z-]+:)*(?:text|bg|border(?:-[trblxyse])?|from|to|via|ring|fill|stroke|divide|outline|decoration)-(?:black|white)(?:\/\d{1,3})?(?![\w-])/g;
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;

const HEX_ALLOWED: Record<string, string[]> = {
  "lib/site.ts": ["#414d60"],
};

const TOKEN_MIRRORS = new Set(["lib/share-card/palette.ts", "lib/share-card/passport-palette.ts"]);

const LEGACY =
  /(?<![\w-])(?:[a-z-]+:)*(?:(?:text|bg|border(?:-[trblxyse])?|from|to|via|ring|fill|stroke|divide|outline|decoration)-(?:gold|mint|coral|lilac|sky|plate|plate-shade|plate-ink|plate-muted|plate-rule|cover|ground-raised|ground-sunk|well|positive|notice|warning|section-ink|neighbors|gallery|furniture|recipes|starsea)|bg-(?:primary|secondary|card-hover|card)|text-(?:primary|on-accent|board)|(?:border(?:-[trblxyse])?|divide|ring|outline)-(?:soft|strong)|rounded(?:-[trblse]{1,2})?-(?:card|inner|plate|control)|shadow-(?:card|lift|plate|raised|modal)|on-(?:plate|cover|board)|plate-grid(?:-stamp|-standard)?|plate-rise|stamp-in|lift|sparkle)(?:\/\d{1,3})?(?![\w-])/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p)) out.push(p);
  }
  return out;
}

const files = [...walk(join(ROOT, "app")), ...walk(join(ROOT, "lib"))];
const rel = (f: string) => relative(ROOT, f).replace(/\\/g, "/");

describe("design tokens in components", () => {
  it("finds files to check", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it("uses token utilities, not raw Tailwind palette classes", () => {
    const hits: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of [...src.matchAll(PALETTE), ...src.matchAll(BLACK_WHITE)]) {
        const line = src.slice(0, m.index).split("\n").length;
        hits.push(`${rel(f)}:${line} ${m[0]}`);
      }
    }
    expect(
      hits,
      "Use a token utility (text-ink, bg-panel, text-muted...) instead. See app/globals.css.",
    ).toEqual([]);
  });

  it("does not hardcode hex colors", () => {
    const hits: string[] = [];
    for (const f of files) {
      if (TOKEN_MIRRORS.has(rel(f))) continue;
      const allowed = HEX_ALLOWED[rel(f)] ?? [];
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(HEX)) {
        if (allowed.includes(m[0].toLowerCase())) continue;
        const line = src.slice(0, m.index).split("\n").length;
        hits.push(`${rel(f)}:${line} ${m[0]}`);
      }
    }
    expect(hits, "Add a token in app/globals.css instead of a hex color.").toEqual([]);
  });

  it("keeps the previous look's utilities out", () => {
    const hits: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(LEGACY)) {
        const line = src.slice(0, m.index).split("\n").length;
        hits.push(`${rel(f)}:${line} ${m[0]}`);
      }
    }
    expect(hits, "Legacy utility. Use the tokens documented in app/globals.css.").toEqual([]);
  });
});


function parseBlock(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`No ${selector} block in globals.css`);
  const body = css.slice(start, css.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

function rgb(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function luminance(color: number[]): number {
  const [r, g, b] = color.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number[], b: number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("token contrast (WCAG AA)", () => {
  const css = readFileSync(join(ROOT, "app", "globals.css"), "utf8");
  const dark = parseBlock(css, ":root");
  const light = { ...dark, ...parseBlock(css, ':root[data-theme="light"]') };

  const SKY = ["--ground", "--ground-mid", "--ground-low", "--ground-glow"];
  const PAPER = ["--sheet", "--paper", "--chip", "--panel"];
  const TEXT_PAIRS: [fg: string[], bg: string[]][] = [
    [["--ground-ink", "--ground-muted", "--ground-link", "--ground-accent"], SKY],
    [["--bar-ink", "--bar-muted"], ["--bar", "--bar-raise"]],
    [["--night-sea-ink", "--night-sea-muted"], ["--night-sea", "--night-sea-mid"]],
    [["--sheet-ink", "--sheet-muted", "--sheet-link"], [...PAPER, "--panel-edge", "--note"]],
    [["--action-bright-ink"], ["--action-bright", "--action-bright-press"]],
    [["--action-deep-ink"], ["--action-deep", "--action-deep-press"]],
    [["--highlight-ink"], ["--highlight", "--highlight-press"]],
    [
      ["--snow"],
      [
        "--neighbors-deep",
        "--gallery-deep",
        "--furniture-deep",
        "--clothing-deep",
        "--recipes-deep",
        "--starsea-deep",
        "--currencies-deep",
        "--shops-deep",
        "--items-deep",
      ],
    ],
    [
      [
        "--neighbors-text",
        "--gallery-text",
        "--furniture-text",
        "--clothing-text",
        "--recipes-text",
        "--starsea-text",
        "--currencies-text",
        "--shops-text",
        "--items-text",
      ],
      ["--paper", "--panel"],
    ],
    [
      ["--sheet-ink"],
      [
        "--neighbors-bright",
        "--gallery-bright",
        "--furniture-bright",
        "--clothing-bright",
        "--recipes-bright",
        "--starsea-bright",
        "--currencies-bright",
        "--shops-bright",
        "--items-bright",
      ],
    ],
    [["--rarity-common-ink"], ["--rarity-common"]],
    [["--sheet-muted", "--sheet-link"], ["--tile", "--sheet-border"]],
    [["--rarity-rare-ink"], ["--rarity-rare"]],
    [["--rarity-stellar-ink"], ["--rarity-stellar"]],
    [["--tag-positive-ink"], ["--tag-positive"]],
    [["--tag-notice-ink"], ["--tag-notice"]],
    [["--tag-warning-ink"], ["--tag-warning"]],
    [["--danger"], PAPER],
    [
      ["--sheet-ink"],
      ["--tile", "--tile-pink", "--tile-blue", "--tile-green", "--tile-plum", "--tile-yellow", "--tile-coral"],
    ],
  ];

  const UI_PAIRS: [fg: string[], bg: string[]][] = [
    [["--ground-focus", "--ground-rule-strong"], SKY],
    [["--sheet-ink", "--line-strong"], ["--sheet", "--paper", "--panel"]],
    [["--action-bright", "--highlight"], ["--bar"]],
    [["--action-deep-press"], ["--sheet", "--paper", "--panel"]],
    [["--hour-on"], ["--sheet", "--panel-edge"]],
    [
      ["--art-line"],
      [
        "--art-tile-mustard",
        "--art-tile-olive",
        "--art-tile-sage",
        "--art-tile-moss",
        "--art-tile-slate",
        "--art-tile-tan",
        "--art-tile-lilac",
        "--art-tile-rose",
      ],
    ],
  ];

  it("the browser bar color matches --bar", () => {
    expect(BAR_COLOR).toBe(dark["--bar"]);
    expect(BAR_COLOR).toBe(light["--bar"]);
  });

  for (const [name, theme] of [
    ["dark", dark],
    ["light", light],
  ] as const) {
    const check = (pairs: [string[], string[]][], min: number) => {
      const fails: string[] = [];
      for (const [fgs, bgs] of pairs) {
        for (const fg of fgs) {
          for (const bg of bgs) {
            if (!theme[fg] || !theme[bg]) {
              fails.push(`${fg} or ${bg} is not defined`);
              continue;
            }
            const ratio = contrast(rgb(theme[fg]), rgb(theme[bg]));
            if (ratio < min) fails.push(`${fg} on ${bg}: ${ratio.toFixed(2)}`);
          }
        }
      }
      return fails;
    };

    it(`${name}: text on its surface is at least 4.5:1`, () => {
      expect(check(TEXT_PAIRS, 4.5)).toEqual([]);
    });

    it(`${name}: focus rings and control edges are at least 3:1`, () => {
      expect(check(UI_PAIRS, 3)).toEqual([]);
    });
  }
});

describe("share card palette", () => {
  const css = readFileSync(join(ROOT, "app", "globals.css"), "utf8");
  const dark = parseBlock(css, ":root");

  it("mirrors the default look's tokens exactly", () => {
    const drift = Object.entries(CARD_TOKENS).filter(([name, hex]) => dark[`--${name}`]?.toLowerCase() !== hex);
    expect(drift, "Copy the value from app/globals.css into lib/share-card/palette.ts.").toEqual([]);
  });
});
