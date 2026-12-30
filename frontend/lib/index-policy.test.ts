import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GOOGLE_ONLY_ROBOTS, hasOurTake, isIndexedPath, newsRobots, robotsFor, UNINDEXED_PAGES } from "@/lib/index-policy";
import leftOutPages from "@/lib/left-out-pages.json";
import { LOCALES } from "@/i18n/locales";
import { PAGE_ROUTES } from "@/lib/route-table";
import { detailPaths } from "@/lib/sitemap";

describe("index policy", () => {
  it("keeps directories and well-performing articles in the index", () => {
    for (const path of ["/", "/clothing", "/items", "/news", "/recipes/mount-veggie-mash", "/furniture/simple-brazier-stand", "/guides/home-rating", "/gallery/baobab-tree", "/news/season-of-snowfall-is-now-live"]) {
      expect(isIndexedPath(path)).toBe(true);
      expect(robotsFor(path)).toBeUndefined();
    }
  });

  it("leaves thin article kinds out of the index but lets crawlers follow their links", () => {
    for (const path of ["/clothing/starry-curls", "/items/shovel", "/furniture-sets/daisy", "/outfit-sets/mocha"]) {
      expect(isIndexedPath(path)).toBe(false);
      expect(robotsFor(path)).toEqual({ index: false, follow: true });
    }
  });

  it("leaves out single furniture and gallery pages one by one", () => {
    for (const path of ["/gallery/lilac-crown-garlic", "/gallery/red-hind", "/gallery/red-hind/", "/gallery/red-hind?from=search"]) {
      expect(isIndexedPath(path), path).toBe(false);
      expect(robotsFor(path, "eng"), path).toEqual({ index: false, follow: true });
    }
    for (const path of ["/gallery", "/gallery/trivia", "/gallery/stunted-tomato", "/gallery/lilac-crown-melon", "/furniture", "/furniture/page/2", "/furniture/spring-bloom-round-chair"]) {
      expect(isIndexedPath(path), path).toBe(true);
      expect(robotsFor(path, "eng"), path).toBeUndefined();
    }
  });

  it("keeps the translated copy of a left-out page as it was", () => {
    expect(robotsFor("/gallery/red-hind", "fra")).toBe(GOOGLE_ONLY_ROBOTS);
    expect(robotsFor("/images", "jpn")).toBe(GOOGLE_ONLY_ROBOTS);
  });

  it("lists each left-out page once, by slug alone", () => {
    expect(Object.keys(leftOutPages)).toEqual(["furniture", "gallery"]);
    expect(leftOutPages.furniture).toHaveLength(631);
    expect(leftOutPages.gallery).toHaveLength(547);
    for (const slugs of Object.values(leftOutPages)) {
      expect(new Set(slugs).size).toBe(slugs.length);
      expect(slugs.filter((slug) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))).toEqual([]);
    }
  });

  it("shares the left-out list with the backend, which must not submit those pages", () => {
    const backend = readFileSync(new URL("../../backend/app/left_out_pages.json", import.meta.url), "utf8");
    expect(JSON.parse(backend)).toEqual(leftOutPages);
  });

  it("marks the utility pages and the held guide and leaves the other utility pages alone", () => {
    expect(UNINDEXED_PAGES).toEqual(["/images", "/developers/icons", "/minicorner/questions", "/guides/snowspring-planet"]);
    for (const path of UNINDEXED_PAGES) expect(robotsFor(path, "eng")).toEqual({ index: false, follow: true });
    for (const path of ["/privacy", "/developers", "/changelog", "/minicorner", "/guides", "/guides/wandering-star-locations", "/guides/season-of-snowfall"]) expect(robotsFor(path, "eng")).toBeUndefined();
  });

  it("tells only Google to skip the other languages", () => {
    expect(robotsFor("/recipes/mount-veggie-mash", "eng")).toBeUndefined();
    for (const [path, locale] of [["/recipes/mount-veggie-mash", "fra"], ["/", "chs"], ["/gallery", "rus"]] as const) {
      const robots = robotsFor(path, locale);
      expect(robots).toEqual({ googleBot: { index: false, follow: true } });
      expect(robots).toBe(GOOGLE_ONLY_ROBOTS);
      expect(robots).not.toHaveProperty("index");
    }
  });

  it("keeps a news page out of the index until our take exists", () => {
    const href = "/news/season-of-snowfall-is-now-live";
    expect(hasOurTake({ take: {} })).toBe(false);
    expect(hasOurTake({ take: { eng: "  " } })).toBe(false);
    expect(hasOurTake({ take: { fra: "Seulement en francais" } })).toBe(false);
    expect(hasOurTake({})).toBe(false);
    expect(hasOurTake({ take: { eng: "Our take." } })).toBe(true);
    expect(newsRobots(href, "eng", false)).toEqual({ index: false, follow: true });
    expect(newsRobots(href, "fra", false)).toEqual({ index: false, follow: true });
    expect(newsRobots(href, "eng", true)).toBeUndefined();
    expect(newsRobots(href, "fra", true)).toEqual({ googleBot: { index: false, follow: true } });
  });

  it("tells every engine to skip left-out articles in any language", () => {
    expect(robotsFor("/clothing/starry-curls", "eng")).toEqual({ index: false, follow: true });
    expect(robotsFor("/clothing/starry-curls", "jpn")).toEqual({ index: false, follow: true });
    expect(robotsFor("/news/season-of-snowfall-is-now-live", "eng")).toBeUndefined();
    expect(robotsFor("/news/season-of-snowfall-is-now-live", "fra")).toEqual({ googleBot: { index: false, follow: true } });
  });

  it("drops left-out articles from the sitemap paths", () => {
    const paths = detailPaths({ clothing: ["starry-curls"], recipes: ["mount-veggie-mash"], items: ["shovel"] }).filter(isIndexedPath);
    expect(paths).toEqual(["/recipes/mount-veggie-mash"]);
  });

  it("never leaves a translated page without a directive", () => {
    for (const route of PAGE_ROUTES) {
      for (const locale of LOCALES.filter((each) => each !== "eng")) {
        expect(robotsFor(route.replace(/\[[^\]]+\]/g, "sample"), locale), `${locale}${route}`).toBeDefined();
      }
    }
  });
});
