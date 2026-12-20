import { INDEXED_LOCALES, isIndexedPath } from "@/lib/index-policy";
import { LOCALES } from "@/i18n/locales";
import robots from "@/app/robots";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  detailPaths,
  lastmodValue,
  parseSitemapFile,
  sitemapFiles,
  SITEMAP_STYLESHEET_PATH,
  sitemapIndexXml,
  sitemapXml,
  STATIC_PATHS,
  withLastmod,
  URLS_PER_FILE,
} from "./sitemap";

const plain = (paths: string[]) => paths.map((path) => ({ path }));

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
    const paths = plain(Array.from({ length: URLS_PER_FILE + 5 }, (_, n) => `/gallery/item-${n}`));
    const first = sitemapXml(paths, "fra", 1)!;
    const second = sitemapXml(paths, "fra", 2)!;
    expect(first.match(/<url>/g)).toHaveLength(URLS_PER_FILE);
    expect(second.match(/<url>/g)).toHaveLength(5);
    expect(URLS_PER_FILE).toBeLessThanOrEqual(50_000);
    expect(sitemapXml(paths, "fra", 3)).toBeNull();
  });

  it("prefixes every locale but English", () => {
    expect(sitemapXml(plain(["/", "/news"]), "eng", 1)).toContain(
      "<loc>https://miracleparade.com/</loc></url>\n<url><loc>https://miracleparade.com/news</loc>",
    );
    expect(sitemapXml(plain(["/", "/news"]), "cht", 1)).toContain(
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
    const xml = sitemapXml(plain(paths), "jpn", 1)!;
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

  it("gives a page its own modification time and leaves it off pages without one", () => {
    const modified = new Map([
      ["/guides/making-money", "2026-12-01T08:30:00+00:00"],
      ["/data/crops", "2026-11-20"],
    ]);
    const entries = withLastmod(["/guides/making-money", "/data/crops", "/about", "/tools"], modified);
    const xml = sitemapXml(entries, "eng", 1)!;
    expect(xml).toContain(
      "<loc>https://miracleparade.com/guides/making-money</loc><lastmod>2026-12-01T08:30:00+00:00</lastmod>",
    );
    expect(xml).toContain("<loc>https://miracleparade.com/data/crops</loc><lastmod>2026-11-20</lastmod>");
    expect(xml).toContain("<url><loc>https://miracleparade.com/about</loc></url>");
    expect(xml.match(/<lastmod>/g)).toHaveLength(2);
  });

  it("keeps only valid W3C datetimes", () => {
    expect(lastmodValue("2026-12-01T08:30:00.123456+00:00")).toBe("2026-12-01T08:30:00.123456+00:00");
    expect(lastmodValue("2026-12-01T08:30:00")).toBe("2026-12-01");
    expect(lastmodValue("2026-12-01")).toBe("2026-12-01");
    expect(lastmodValue("2026-13-45")).toBeUndefined();
    expect(lastmodValue("2026-02-31T10:00:00Z")).toBeUndefined();
    expect(lastmodValue("yesterday")).toBeUndefined();
    expect(lastmodValue(undefined)).toBeUndefined();
  });
});

describe("the sitemap stylesheet", () => {
  const stylesheetLine = '<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>';

  it("is referenced right after the declaration and the file still reads as a urlset", () => {
    const xml = sitemapXml(plain(["/about", "/tools"]), "eng", 1)!;
    const lines = xml.split("\n");
    expect(lines[0]).toBe('<?xml version="1.0" encoding="UTF-8"?>');
    expect(lines[1]).toBe(stylesheetLine);
    expect(lines[2]).toBe('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(lines.at(-2)).toBe("</urlset>");
    expect(xml.match(/<url>/g)).toHaveLength(2);
    expect(xml.match(/<\/url>/g)).toHaveLength(2);
    expect(sitemapIndexXml(10).split("\n")[1]).toBe(stylesheetLine);
  });

  it("is a same-origin file that robots.txt allows and the sitemap does not list", () => {
    expect(SITEMAP_STYLESHEET_PATH).toBe("/sitemap.xsl");
    const file = readFileSync(new URL("../public/sitemap.xsl", import.meta.url), "utf8");
    expect(file).toContain("http://www.sitemaps.org/schemas/sitemap/0.9");
    expect(file).not.toMatch(/https?:\/\/(?!www\.w3\.org|www\.sitemaps\.org)/);
    for (const group of robots().rules as { disallow?: string | string[] }[]) {
      for (const rule of [group.disallow ?? []].flat()) {
        expect(SITEMAP_STYLESHEET_PATH.startsWith(rule.replace(/\*\?$/, "\u0000"))).toBe(false);
      }
    }
    expect(STATIC_PATHS).not.toContain(SITEMAP_STYLESHEET_PATH);
    expect(sitemapXml(plain(STATIC_PATHS), "eng", 1)).not.toContain("sitemap.xsl</loc>");
  });
});
