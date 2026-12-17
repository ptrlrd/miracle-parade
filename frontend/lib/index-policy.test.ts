import { describe, expect, it } from "vitest";
import { isIndexedPath, robotsFor } from "@/lib/index-policy";
import { detailPaths } from "@/lib/sitemap";

describe("index policy", () => {
  it("keeps directories and well-performing articles in the index", () => {
    for (const path of ["/", "/clothing", "/items", "/news", "/recipes/mount-veggie-mash", "/furniture/simple-brazier-stand", "/guides/home-rating", "/omnidex/baobab-tree"]) {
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

  it("keeps only the chosen languages in the index", () => {
    expect(robotsFor("/recipes/mount-veggie-mash", "eng")).toBeUndefined();
    expect(robotsFor("/recipes/mount-veggie-mash", "fra")).toEqual({ index: false, follow: true });
    expect(robotsFor("/", "chs")).toEqual({ index: false, follow: true });
  });

  it("drops left-out articles from the sitemap paths", () => {
    const paths = detailPaths({ clothing: ["starry-curls"], recipes: ["mount-veggie-mash"], items: ["shovel"] }).filter(isIndexedPath);
    expect(paths).toEqual(["/recipes/mount-veggie-mash"]);
  });
});
