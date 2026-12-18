import { INDEXED_LOCALES, isIndexedPath } from "@/lib/index-policy";
import { LOCALES } from "@/i18n/locales";
import robots from "@/app/robots";
import { describe, expect, it } from "vitest";
import {
  detailPaths,
  parseSitemapFile,
  sitemapFiles,
  sitemapIndexXml,
  sitemapXml,
  STATIC_PATHS,
  URLS_PER_FILE,
} from "./sitemap";

describe("sitemaps", () => {
  it("lists one file per locale while the paths fit in one", () => {
    expect(sitemapFiles(STATIC_PATHS.length)).toEqual(INDEXED_LOCALES.map((locale) => `${locale}-1.xml`));
    expect(parseSitemapFile("fra-1.xml")).toBeNull();
    expect(parseSitemapFile("eng-1.xml")).toEqual({ locale: "eng", part: 1 });
    expect(sitemapIndexXml(10)).toContain("<loc>https://miracleparade.com/sitemaps/eng-1.xml</loc>");
  });

  it("splits a locale into several files past the limit", () => {
    const files = sitemapFiles(URLS_PER_FILE * 2 + 1);
    expect(files).toHaveLength(INDEXED_LOCALES.length * 3);
    expect(files.slice(0, 3)).toEqual(["eng-1.xml", "eng-2.xml", "eng-3.xml"]);
  });

  it("keeps every file within the sitemap limit", () => {
    const paths = Array.from({ length: URLS_PER_FILE + 5 }, (_, n) => `/gallery/item-${n}`);
    const first = sitemapXml(paths, "fra", 1)!;
    const second = sitemapXml(paths, "fra", 2)!;
    expect(first.match(/<url>/g)).toHaveLength(URLS_PER_FILE);
    expect(second.match(/<url>/g)).toHaveLength(5);
    expect(URLS_PER_FILE).toBeLessThanOrEqual(50_000);
    expect(sitemapXml(paths, "fra", 3)).toBeNull();
  });

  it("prefixes every locale but English", () => {
    expect(sitemapXml(["/", "/news"], "eng", 1)).toContain(
      "<loc>https://miracleparade.com/</loc></url>\n<url><loc>https://miracleparade.com/news</loc>",
    );
    expect(sitemapXml(["/", "/news"], "cht", 1)).toContain(
      "<loc>https://miracleparade.com/cht</loc></url>\n<url><loc>https://miracleparade.com/cht/news</loc>",
    );
  });

  it("reads only well-formed file names", () => {
    expect(parseSitemapFile("eng-2.xml")).toEqual({ locale: "eng", part: 2 });
    for (const bad of ["xyz-1.xml", "eng-0.xml", "eng.xml", "eng-1", "../eng-1.xml"]) {
      expect(parseSitemapFile(bad)).toBeNull();
    }
  });

  it("keeps the main index to English only", () => {
    const xml = sitemapIndexXml(10);
    expect(xml.match(/<sitemap>/g)).toHaveLength(1);
    expect(xml).toContain("/sitemaps/eng-1.xml");
    expect(xml).not.toContain("sitemaps-all");
    expect(xml).not.toContain("/sitemaps/fra-1.xml");
  });

  it("lists every language in the all-languages index", () => {
    const xml = sitemapIndexXml(10, true);
    expect(xml.match(/<sitemap>/g)).toHaveLength(LOCALES.length);
    for (const locale of LOCALES) {
      expect(xml).toContain(`<loc>https://miracleparade.com/sitemaps-all/${locale}-1.xml</loc>`);
    }
    expect(sitemapFiles(URLS_PER_FILE + 1, LOCALES)).toHaveLength(LOCALES.length * 2);
    expect(parseSitemapFile("fra-1.xml", true)).toEqual({ locale: "fra", part: 1 });
    expect(parseSitemapFile("xyz-1.xml", true)).toBeNull();
  });

  it("leaves left-out article sections out of every language", () => {
    const paths = [
      "/clothing",
      "/news",
      ...detailPaths({ clothing: ["starry-curls"], news: ["167638"], items: ["shovel"], recipes: ["mount-veggie-mash"] }).filter(isIndexedPath),
    ];
    const xml = sitemapXml(paths, "jpn", 1)!;
    expect(xml).toContain("https://miracleparade.com/jpn/recipes/mount-veggie-mash");
    expect(xml).toContain("https://miracleparade.com/jpn/clothing</loc>");
    expect(xml).not.toContain("starry-curls");
    expect(xml).not.toContain("/news/");
    expect(xml).not.toContain("/items/");
  });

  it("does not point crawlers at the all-languages index from robots.txt", () => {
    expect(robots().sitemap).toBe("https://miracleparade.com/sitemap.xml");
    expect(JSON.stringify(robots())).not.toContain("sitemap-all");
  });
});
