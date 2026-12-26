import { INDEXED_LOCALES } from "@/lib/index-policy";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { alternatesFor, clip, fitTitle, jsonLd, localePath, shareMeta } from "@/lib/seo";

describe("clip", () => {
  it("leaves short text alone", () => {
    expect(clip("A short line.")).toBe("A short line.");
  });

  it("ends at a sentence when one fits", () => {
    const text = `${"First sentence that is long enough to count as most of the room, with more detail in it. "}${"x".repeat(200)}`;
    expect(clip(text)).toBe(
      "First sentence that is long enough to count as most of the room, with more detail in it.",
    );
  });

  it("ends at a word with an ellipsis otherwise", () => {
    const clipped = clip("word ".repeat(80));
    expect(clipped.length).toBeLessThanOrEqual(160);
    expect(clipped.endsWith("word…")).toBe(true);
  });
});

describe("fitTitle", () => {
  it("keeps the site name when there is room", () => {
    expect(fitTitle("Shops")).toEqual({ title: "Shops - Petit Planet", shown: "Shops - Petit Planet" });
  });

  it("drops the site name from a long title", () => {
    const fitted = fitTitle("Making Friends in the Starsea", "Petit Planet Guide");
    expect(fitted.title).toEqual({ absolute: "Making Friends in the Starsea - Petit Planet Guide" });
  });

  it("does not repeat the site name", () => {
    expect(fitTitle("About Miracle Parade").shown).toBe("About Miracle Parade - Petit Planet Wiki");
  });
});

describe("language alternates", () => {
  it("keeps a canonical and lists language alternates only for indexed locales", () => {
    const alternates = alternatesFor("/gallery/starlit-koi", "kor")!;
    expect(alternates.canonical).toBe("/kor/gallery/starlit-koi");
    const languages = (alternates.languages ?? {}) as Record<string, string>;
    expect(Object.keys(languages)).toHaveLength(INDEXED_LOCALES.length > 1 ? INDEXED_LOCALES.length + 1 : 0);
    expect(languages["zh-Hans"]).toBeUndefined();
    expect(languages.id).toBeUndefined();
  });

  it("gives a translated page its own canonical and no links to the other languages", () => {
    expect(alternatesFor("/gallery/starlit-koi", "jpn")).toEqual({ canonical: "/jpn/gallery/starlit-koi" });
    expect(alternatesFor("/gallery/starlit-koi", "eng")).toEqual({ canonical: "/gallery/starlit-koi" });
  });

  it("gives the redeemable codes page its own canonical in every language", () => {
    expect(alternatesFor("/redeemable-codes", "eng")?.canonical).toBe("/redeemable-codes");
    expect(alternatesFor("/redeemable-codes", "fra")).toEqual({ canonical: "/fra/redeemable-codes" });
    expect(localePath("/redeemable-codes", "jpn")).toBe("/jpn/redeemable-codes");
  });

  it("keeps English unprefixed and prefixes the rest", () => {
    expect(localePath("/", "eng")).toBe("/");
    expect(LOCALES.filter((locale) => locale !== "eng").map((locale) => localePath("/", locale))).toEqual(
      LOCALES.filter((locale) => locale !== "eng").map((locale) => `/${locale}`),
    );
  });

  it("names the page locale and the others for sharing", () => {
    const shared = shareMeta("cht", { title: "t", description: "d", href: "/news" });
    expect(shared.locale).toBe("zh_TW");
    expect(shared.alternateLocale).toHaveLength(LOCALES.length - 1);
    expect(shared.alternateLocale).not.toContain("zh_TW");
    expect(shared.url).toBe("/cht/news");
  });
});

describe("jsonLd", () => {
  it("never writes an angle bracket, so typed text cannot close the script tag", () => {
    const typed = "</script><script>alert(1)</script><!--";
    const written = jsonLd({ name: typed });
    expect(written).not.toContain("<");
    expect(JSON.parse(written)).toEqual({ name: typed });
  });
});
