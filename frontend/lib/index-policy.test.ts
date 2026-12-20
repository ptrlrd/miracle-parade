import { describe, expect, it } from "vitest";
import { GOOGLE_ONLY_ROBOTS, isIndexedPath, robotsFor } from "@/lib/index-policy";
import { LOCALES } from "@/i18n/locales";
import { PAGE_ROUTES } from "@/lib/route-table";
import { detailPaths } from "@/lib/sitemap";

describe("index policy", () => {
  it("keeps directories and well-performing articles in the index", () => {
    for (const path of ["/", "/clothing", "/items", "/news", "/recipes/mount-veggie-mash", "/furniture/simple-brazier-stand", "/guides/home-rating", "/gallery/baobab-tree"]) {
      expect(isIndexedPath(path)).toBe(true);
      expect(robotsFor(path)).toBeUndefined();
    }
  });

  it("leaves thin article kinds out of the index but lets crawlers follow their links", () => {
    for (const path of ["/clothing/starry-curls", "/items/shovel", "/furniture-sets/daisy", "/outfit-sets/mocha", "/news/season-of-snowfall-167638"]) {
      expect(isIndexedPath(path)).toBe(false);
      expect(robotsFor(path)).toEqual({ index: false, follow: true });
    }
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

  it("tells every engine to skip left-out articles in any language", () => {
    expect(robotsFor("/clothing/starry-curls", "eng")).toEqual({ index: false, follow: true });
    expect(robotsFor("/clothing/starry-curls", "jpn")).toEqual({ index: false, follow: true });
    expect(robotsFor("/news/season-of-snowfall-167638", "fra")).toEqual({ index: false, follow: true });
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
