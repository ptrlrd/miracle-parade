// @ts-expect-error next ships this compiled module without type declarations
import { match, compile } from "next/dist/compiled/path-to-regexp";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { exactMoveRules, RETIRED_PAGES, RETIRED_SYSTEM_HOMES, retiredRules } from "@/lib/retired-rules";
import { isRetiredTable, tableHref, tableSectionHref } from "@/lib/table-href";
import { findSystem, SYSTEMS } from "@/lib/systems";
import { DATA_INDEX_HOME, REDEEM_CODES_HOME, retiredRedirect, RETIRED_SECTIONS, RETIRED_TABLES, retiredHref } from "@/lib/retired-tables";
import { isPageRoute } from "@/lib/route-table";
import { sitemapPaths } from "@/lib/sitemap";

vi.setConfig({ testTimeout: 60_000 });

const FRONTEND = process.cwd();
const BACKEND = join(FRONTEND, "..", "backend");
const SKIPPED_DIRS = new Set(["node_modules", ".next", "out", "coverage", ".git", "test-results"]);
const SCANNED = /\.(ts|tsx|json|md|txt|css|mjs)$/;
const SELF = new Set([
  "lib/retired-tables.test.ts",
  "lib/retired-rules.ts",
  "lib/guessed-routes.ts",
  "lib/guessed-routes.test.ts",
  "lib/sitemap-timestamps.test.ts",
]);

function redirectFor(url: string): string | null {
  const [path, query] = url.split("?");
  for (const rule of retiredRules()) {
    const hit = match(rule.source)(path);
    if (hit) {
      const [destination, fixed] = rule.destination.split("?");
      const target = compile(destination)(hit.params as Record<string, string | string[]>);
      const joined = [fixed, query].filter(Boolean).join("&");
      return joined ? `${target}?${joined}` : target;
    }
  }
  return null;
}

function filesUnder(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!SKIPPED_DIRS.has(name)) found.push(...filesUnder(path));
    } else if (SCANNED.test(name)) {
      found.push(path);
    }
  }
  return found;
}

const DATA_LINK = /(?<![\w@.-])\/data(?:\/([a-z0-9-]+))?(?![\w-])/g;

function dataLinks(text: string): string[] {
  return [...text.matchAll(DATA_LINK)].map((found) => found[0]);
}

const SERVED_TABLES = [
  "achievements", "bond-levels", "catching", "cooking", "creature-sizes", "creature-trivia", "crop-grades",
  "currencies", "daily-tasks", "drops", "events", "farming", "flower-breeding", "friendship", "furniture-dyeing",
  "furniture-sets", "galaxy-comparison", "greenmarket-crops", "growth-stages", "hair-dye", "home-rating", "icons",
  "islets", "item-sources", "letters", "luca-arbor", "luca-fruits", "minicorner-tags", "neighbor-homes",
  "neighbor-keepsakes", "neighbor-planner", "neighbor-requests", "neighbor-routines", "neighbor-services",
  "neighbor-stories", "omni-gallery", "omnidex", "outfit-sets", "quests", "ranks-and-collectibles", "reactions",
  "redeem-codes", "rhythm-game", "season-of-snowfall", "shops", "starsea-call-pools", "titles", "traffic-quiz",
  "upgrades", "vignettes", "voyage-companions", "weather",
];

describe("retired tables", () => {
  it("sends each old table address to its new home in every language", () => {
    for (const [key, home] of Object.entries(RETIRED_TABLES)) {
      const target = retiredRedirect(key);
      expect(home.path.length).toBeGreaterThan(0);
      expect(redirectFor(`/data/${key}`)).toBe(target);
      expect(redirectFor(`/eng/data/${key}`)).toBe(target);
      expect(redirectFor(`/jpn/data/${key}`)).toBe(`/jpn${target}`);
      expect(redirectFor(`/fra/data/${key}`)).toBe(`/fra${target}`);
    }
  });

  it("sends the old redeem codes table straight to the new page, not through the guide address", () => {
    expect(REDEEM_CODES_HOME).toBe("/redeemable-codes");
    expect(redirectFor("/data/redeem-codes")).toBe("/redeemable-codes");
    expect(redirectFor("/fra/data/redeem-codes")).toBe("/fra/redeemable-codes");
  });

  it("keeps the query string", () => {
    expect(redirectFor("/data/redeem-codes?x=1")).toBe(`${REDEEM_CODES_HOME}?x=1`);
    expect(redirectFor("/jpn/data/minicorner-tags?x=1")).toBe("/jpn/minicorner?x=1");
  });

  it("matches only the exact table address", () => {
    expect(redirectFor("/data/glenn")).toBeNull();
    expect(redirectFor("/data/redeem-codes-extra")).toBeNull();
    expect(redirectFor("/data/redeem-codes/more")).toBeNull();
    expect(redirectFor("/jpn/data/glenn")).toBeNull();
    expect(isPageRoute("/data/glenn")).toBe(false);
    expect(isPageRoute("/data/shops")).toBe(false);
  });

  it("sends the old index address on to the game systems page in every language", () => {
    expect(redirectFor("/data")).toBe(DATA_INDEX_HOME);
    expect(redirectFor("/eng/data")).toBe(DATA_INDEX_HOME);
    expect(redirectFor("/jpn/data")).toBe(`/jpn${DATA_INDEX_HOME}`);
    expect(redirectFor("/data?x=1")).toBe(`${DATA_INDEX_HOME}?x=1`);
    expect(isPageRoute("/data")).toBe(false);
    expect(isPageRoute(DATA_INDEX_HOME)).toBe(true);
  });

  it("sends each removed system page to a page that exists and keeps the others", () => {
    for (const [slug, target] of Object.entries(RETIRED_SYSTEM_HOMES)) {
      expect(findSystem(slug)).toBeUndefined();
      expect(redirectFor(`/systems/${slug}`)).toBe(target);
      expect(redirectFor(`/fra/systems/${slug}`)).toBe(`/fra${target}`);
      expect(isPageRoute(target.split("#")[0])).toBe(true);
    }
    for (const system of SYSTEMS) expect(redirectFor(`/systems/${system.slug}`)).toBeNull();
  });

  it("gives every table the registry serves a new home", () => {
    expect(Object.keys(RETIRED_TABLES).sort()).toEqual([...SERVED_TABLES].sort());
  });

  it("never loops and always lands on a page that exists", () => {
    for (const [key, home] of Object.entries(RETIRED_TABLES)) {
      expect(home.path).not.toBe(`/data/${key}`);
      expect(home.path.startsWith("/data")).toBe(false);
      expect(isPageRoute(home.path)).toBe(true);
      expect(redirectFor(home.path)).toBeNull();
    }
    for (const [from, to] of RETIRED_PAGES) {
      expect(isPageRoute(from)).toBe(false);
      expect(isPageRoute(to.split(/[?#]/)[0])).toBe(true);
      expect(redirectFor(to.split(/[?#]/)[0])).toBeNull();
    }
  });

  it("sends the removed tool addresses on in every language", () => {
    expect(redirectFor("/tools/profit-calculator")).toBe("/gallery");
    expect(redirectFor("/eng/tools/profit-calculator")).toBe("/gallery");
    expect(redirectFor("/jpn/tools/profit-calculator?x=1")).toBe("/jpn/gallery?x=1");
    expect(exactMoveRules("/a", "/b")).toHaveLength(3);
  });

  it("sends the old Starsea Call tracker address to the tracker on the main page in every language", () => {
    expect(redirectFor("/tools/starsea-call-tracker")).toBe("/starsea-call#tracker");
    expect(redirectFor("/eng/tools/starsea-call-tracker")).toBe("/starsea-call#tracker");
    expect(redirectFor("/jpn/tools/starsea-call-tracker")).toBe("/jpn/starsea-call#tracker");
    expect(isPageRoute("/tools/starsea-call-tracker")).toBe(false);
    expect(retiredRules().filter((rule) => rule.source.includes("starsea-call-tracker"))).toHaveLength(3);
  });

  it("sends the old Trading board to the Trading tab in one step", () => {
    expect(redirectFor("/tools/trade-board")).toBe("/market?view=trading");
    expect(redirectFor("/eng/tools/trade-board")).toBe("/market?view=trading");
    expect(redirectFor("/fra/tools/trade-board")).toBe("/fra/market?view=trading");
    expect(redirectFor("/jpn/tools/trade-board")).toBe("/jpn/market?view=trading");
    expect(isPageRoute("/tools/trade-board")).toBe(false);
    expect(retiredRules().filter((rule) => rule.source.includes("trade-board"))).toHaveLength(3);
    for (const rule of retiredRules().filter((each) => each.source.includes("trade-board"))) {
      expect(rule.permanent).toBe(true);
    }
  });

  it("points every table link at the new home", () => {
    for (const [key, home] of Object.entries(RETIRED_TABLES)) {
      expect(isRetiredTable(key)).toBe(true);
      expect(tableHref(key)).toBe(retiredHref(home));
    }
    expect(isRetiredTable("daily-quests")).toBe(false);
    expect(isRetiredTable("constructor")).toBe(false);
    expect(tableHref("daily-quests")).toBe(DATA_INDEX_HOME);
  });

  it("leaves every data address out of the sitemap and lists the pages that took their place", async () => {
    const paths = await sitemapPaths();
    expect(paths.filter((path) => path === "/data" || path.startsWith("/data/"))).toEqual([]);
    for (const key of Object.keys(RETIRED_TABLES)) expect(paths).not.toContain(`/data/${key}`);
    expect(paths).toEqual(
      expect.arrayContaining(["/achievements", "/beat-boogie", "/memos", "/gallery/trivia", "/systems"]),
    );
  });

  it("keeps no internal link to the removed data pages", () => {
    const hits: string[] = [];
    const files = [...filesUnder(FRONTEND), join(BACKEND, "seed", "guides.json")];
    for (const file of files) {
      const name = relative(FRONTEND, file).replaceAll("\\", "/");
      if (SELF.has(name)) continue;
      for (const link of dataLinks(readFileSync(file, "utf8"))) hits.push(`${name}: ${link}`);
    }
    expect(hits).toEqual([]);
  });

  it("gives the question box the same homes as the site", () => {
    const source = readFileSync(join(BACKEND, "app", "services", "table_paths.py"), "utf8");
    const block = /RETIRED_TABLE_PATHS = \{([^}]*)\}/.exec(source)?.[1] ?? "";
    const backend = Object.fromEntries([...block.matchAll(/"([a-z-]+)": "([^"]+)"/g)].map((found) => [found[1], found[2]]));
    const frontend = Object.fromEntries(Object.entries(RETIRED_TABLES).map(([key, home]) => [key, retiredHref(home)]));
    expect(backend).toEqual(frontend);
  });

  it("sends a section to its own page when the table is split across pages", () => {
    for (const [at, home] of Object.entries(RETIRED_SECTIONS)) {
      const [key, section] = at.split("/");
      expect(isRetiredTable(key)).toBe(true);
      expect(isPageRoute(home.path)).toBe(true);
      expect(tableSectionHref(key, section)).toBe(retiredHref(home));
    }
    expect(tableSectionHref("ranks-and-collectibles", "minicorner-level")).toBe("/minicorner#ranks");
    expect(tableSectionHref("shops", "glenn-offers")).toBe("/shops/glenns-goods#glenn-offers");
    expect(tableSectionHref("shops", "wardrobe-winter-banquet")).toBe("/shops/neighbor-wardrobe#wardrobe-winter-banquet");
    expect(tableSectionHref("shops", "general")).toBe("/shops");
  });

  it("gives the question box the same section homes as the site", () => {
    const source = readFileSync(join(BACKEND, "app", "services", "table_paths.py"), "utf8");
    const block = /RETIRED_SECTION_PATHS = \{([^}]*)\}/.exec(source)?.[1] ?? "";
    const backend = Object.fromEntries(
      [...block.matchAll(/"([a-z0-9-]+\/[a-z0-9-]+)": "([^"]+)"/g)].map((found) => [found[1], found[2]]),
    );
    const frontend = Object.fromEntries(
      Object.entries(RETIRED_SECTIONS).map(([at, home]) => [at, retiredHref(home)]),
    );
    expect(backend).toEqual(frontend);
  });
});
