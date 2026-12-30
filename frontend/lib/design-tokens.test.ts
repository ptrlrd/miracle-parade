import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { BAR_COLOR } from "./site";
import { CARD_TOKENS } from "./share-card/palette";

vi.setConfig({ testTimeout: 60_000 });

const ROOT = join(__dirname, "..");
const PALETTE =
  /(?<![\w-])(?:[a-z-]+:)*(?:text|bg|border(?:-[trblxyse])?|from|to|via|ring|fill|stroke|placeholder|divide|outline|shadow|decoration|accent|caret)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|gray|slate|zinc|neutral|stone|black|white)(?:-\d{2,3})(?:\/\d{1,3})?(?![\w-])/g;
const BLACK_WHITE =
  /(?<![\w-])(?:[a-z-]+:)*(?:text|bg|border(?:-[trblxyse])?|from|to|via|ring|fill|stroke|divide|outline|decoration)-(?:black|white)(?:\/\d{1,3})?(?![\w-])/g;
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;

const HEX_ALLOWED: Record<string, string[]> = {
  "lib/site.ts": ["#171238"],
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

  it("takes every layer from the --z-index tokens, listed from the lowest to the highest", () => {
    const css = readFileSync(join(ROOT, "app/globals.css"), "utf8");
    const layers = [...css.matchAll(/^\s*--z-index-([a-z]+): (-?\d+);/gm)].map((m) => ({ name: m[1], at: Number(m[2]) }));
    expect(layers.map((layer) => layer.name)).toEqual([
      "under", "cover", "lift", "edge", "bar", "drop", "dock", "float", "notice", "header", "full", "skip",
    ]);
    expect(layers.map((layer) => layer.at)).toEqual(layers.map((layer) => layer.at).sort((a, b) => a - b));
    expect([...css.matchAll(/z-index:(?!\s*var\(--z-index-)[^;]+;/g)].map((m) => m[0])).toEqual([]);
    const hits: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/(?<=[\s"'`:])-?z-(?:\d+|\[[^\]]+\])(?=[\s"'`])|\bzIndex\b/g)) {
        hits.push(`${rel(f)}:${src.slice(0, m.index).split("\n").length} ${m[0]}`);
      }
    }
    expect(hits, "Use a layer utility such as z-bar or z-dock. See Layers in DESIGN.md.").toEqual([]);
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
  const body = css.slice(start, css.indexOf("\n}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6}|var\(--[\w-]+\))\s*;/g)) out[m[1]] = m[2];
  return out;
}

function resolve(theme: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of Object.keys(theme)) {
    let value = theme[name];
    for (let hops = 0; hops < 8 && value.startsWith("var("); hops++) value = theme[value.slice(4, -1)] ?? "";
    if (value.startsWith("#")) out[name] = value;
  }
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
  const light = resolve(parseBlock(css, ":root"));
  const dark = resolve({ ...parseBlock(css, ":root"), ...parseBlock(css, ':root[data-theme="dark"]') });

  const SURFACES = ["--ground", "--ground-deep", "--surface", "--panel-edge", "--lantern-wash", "--peach"];
  const DEEP_HUES = [
    "--neighbors-deep",
    "--gallery-deep",
    "--furniture-deep",
    "--clothing-deep",
    "--recipes-deep",
    "--starsea-deep",
    "--currencies-deep",
    "--shops-deep",
    "--items-deep",
  ];
  const TEXT_HUES = DEEP_HUES.map((name) => name.replace("-deep", "-text"));
  const BRIGHT_HUES = DEEP_HUES.map((name) => name.replace("-deep", "-bright"));
  const NIGHT = ["--night", "--night-2", "--night-3"];

  const TEXT_PAIRS: [fg: string[], bg: string[]][] = [
    [["--ink", "--ink-soft", "--lantern-text"], SURFACES],
    [["--night-ink", "--night-soft"], NIGHT],
    [["--lantern-ink"], ["--lantern", "--lantern-glow", "--lantern-press"]],
    [["--pick-ink"], ["--pick"]],
    [TEXT_HUES, ["--surface", "--ground-deep", "--ground"]],
    [["--tag-positive-ink"], ["--tag-positive"]],
    [["--tag-notice-ink"], ["--tag-notice"]],
    [["--tag-warning-ink"], ["--tag-warning"]],
    [["--rarity-common-ink"], ["--rarity-common"]],
    [["--rarity-rare-ink"], ["--rarity-rare"]],
    [["--rarity-stellar-ink"], ["--rarity-stellar"]],
    [["--danger"], ["--ground", "--surface", "--ground-deep"]],
  ];
  const LIGHT_ONLY_TEXT: [fg: string[], bg: string[]][] = [
    [["--snow"], DEEP_HUES],
    [["--ink"], BRIGHT_HUES],
    [["--ink"], ["--tile", "--tile-pink", "--tile-blue", "--tile-green", "--tile-plum", "--tile-yellow", "--tile-coral"]],
  ];

  const UI_PAIRS: [fg: string[], bg: string[]][] = [
    [["--ground-focus", "--line-strong"], ["--ground", "--ground-deep", "--surface", "--peach"]],
    [["--lantern", "--lantern-glow"], NIGHT],
    [["--hour-on"], ["--surface", "--panel-edge"]],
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

  it("the browser bar color is the night band", () => {
    expect(BAR_COLOR).toBe(light["--night"]);
    expect(BAR_COLOR).toBe(dark["--night"]);
  });

  it("keeps the owner's five colors", () => {
    expect([light["--night"], light["--lantern"], light["--ground"], light["--ground-deep"], light["--lantern-wash"]]).toEqual([
      "#171238",
      "#f5b841",
      "#f6f1f5",
      "#ece5ee",
      "#fdf3dc",
    ]);
  });

  for (const [name, theme] of [
    ["light", light],
    ["dark", dark],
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
      expect(check(name === "light" ? [...TEXT_PAIRS, ...LIGHT_ONLY_TEXT] : TEXT_PAIRS, 4.5)).toEqual([]);
    });

    it(`${name}: focus rings and control edges are at least 3:1`, () => {
      expect(check(UI_PAIRS, 3)).toEqual([]);
    });
  }

  it("keeps links readable on their hover color on every surface", () => {
    const night = /--c-hover: color-mix\(in srgb, var\((--[\w-]+)\) (\d+)%, var\((--[\w-]+)\)\)/.exec(css)!;
    const share = Number(night[2]) / 100;
    const nightHover = rgb(light[night[1]]).map((v, i) => v * share + rgb(light[night[3]])[i] * (1 - share));
    const links = [...css.matchAll(/--c-link: var\((--[\w-]+)\);(?:\s*--c-link-hover: var\((--[\w-]+)\);)?/g)];
    expect(links.length).toBeGreaterThanOrEqual(6);
    for (const theme of [light, dark]) {
      for (const [, text, hover] of links) {
        expect(hover, text).toBeDefined();
        const background = hover === "--c-hover" ? nightHover : rgb(theme[hover]);
        expect(contrast(rgb(theme[text]), background), `${text} on ${hover}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("share card palette", () => {
  const HEX6 = /^#[0-9a-f]{6}$/;

  it("holds its own valid colors", () => {
    const bad = Object.entries(CARD_TOKENS).filter(([, hex]) => !HEX6.test(hex));
    expect(bad).toEqual([]);
  });

  it("keeps card text readable on the card surfaces", () => {
    const pairs: [string, string][] = [
      ["ground-ink", "ground"],
      ["ground-muted", "ground"],
      ["sheet-ink", "sheet"],
      ["sheet-muted", "paper"],
    ];
    const fails = pairs.filter(
      ([fg, bg]) => contrast(rgb(CARD_TOKENS[fg as keyof typeof CARD_TOKENS]), rgb(CARD_TOKENS[bg as keyof typeof CARD_TOKENS])) < 4.5,
    );
    expect(fails).toEqual([]);
  });
});
