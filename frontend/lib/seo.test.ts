import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { alternatesFor, clip, fitTitle, localePath, shareMeta } from "@/lib/seo";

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
  it("lists every locale and an x-default", () => {
    const alternates = alternatesFor("/gallery/starlit-koi", "kor")!;
    const languages = alternates.languages as Record<string, string>;
    expect(alternates.canonical).toBe("/kor/gallery/starlit-koi");
    expect(Object.keys(languages)).toHaveLength(LOCALES.length + 1);
    expect(languages["x-default"]).toBe("/gallery/starlit-koi");
    expect(languages.en).toBe("/gallery/starlit-koi");
    expect(languages["zh-Hans"]).toBe("/chs/gallery/starlit-koi");
    expect(languages["zh-Hant"]).toBe("/cht/gallery/starlit-koi");
    expect(languages.id).toBe("/ind/gallery/starlit-koi");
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

  it("leaves the query and hash out of canonical, alternates and share url", () => {
    const alternates = alternatesFor("/gallery?type=fish#list", "fra")!;
    const languages = alternates.languages as Record<string, string>;
    expect(alternates.canonical).toBe("/fra/gallery");
    expect(languages["x-default"]).toBe("/gallery");
    expect(Object.values(languages).every((href) => !/[?#]/.test(href))).toBe(true);
    expect(alternatesFor("?q=koi", "eng")!.canonical).toBe("/");
    expect(shareMeta("eng", { title: "t", description: "d", href: "/market?server=tw" }).url).toBe("/market");
  });
});
