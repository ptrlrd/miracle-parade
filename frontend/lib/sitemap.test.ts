import { INDEXED_LOCALES } from "@/lib/index-policy";
import { describe, expect, it } from "vitest";
import {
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
    expect(parseSitemapFile("rus-1.xml")).toEqual({ locale: "rus", part: 1 });
    expect(sitemapIndexXml(10)).toContain("<loc>https://miracleparade.com/sitemaps/kor-1.xml</loc>");
  });

  it("splits a locale into several files past the limit", () => {
    const files = sitemapFiles(URLS_PER_FILE * 2 + 1);
    expect(files).toHaveLength(INDEXED_LOCALES.length * 3);
    expect(files.slice(0, 4)).toEqual(["eng-1.xml", "eng-2.xml", "eng-3.xml", "rus-1.xml"]);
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
    expect(parseSitemapFile("tha-2.xml")).toEqual({ locale: "tha", part: 2 });
    for (const bad of ["xyz-1.xml", "eng-0.xml", "eng.xml", "eng-1", "../eng-1.xml"]) {
      expect(parseSitemapFile(bad)).toBeNull();
    }
  });
});
