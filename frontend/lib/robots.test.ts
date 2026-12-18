import { DEFAULT_LOCALE, LOCALES } from "@/i18n/locales";
import { describe, expect, it } from "vitest";
import {
  PARAMETER_EXCEPTIONS,
  PARAMETER_PATHS,
  SHARE_PICTURE_CRAWLERS_TO_KEEP_OUT,
  SEARCH_ENGINE_WITHOUT_TRANSLATIONS,
  disallowedPaths,
  robotsRules,
} from "./robots";

describe("robots", () => {
  it("keeps every language's edit and account pages out of crawls", () => {
    const paths = disallowedPaths();
    expect(paths).toContain("/contribute");
    expect(paths).toContain("/jpn/contribute");
    expect(paths).toContain("/kor/account");
    expect(paths).toContain("/tur/tools/questions/");
    expect(paths).not.toContain("/eng/contribute");
    expect(paths.some((path) => path.includes("*"))).toBe(false);
  });

  it("keeps filtered and shared-link addresses out of crawls but lets share pictures through", () => {
    expect(PARAMETER_PATHS).toBe("/*?");
    expect(PARAMETER_EXCEPTIONS.every((path) => path.length > PARAMETER_PATHS.length)).toBe(true);
  });

  it("keeps the AI and SEO crawler group out of share pictures", () => {
    const [, crawlers] = robotsRules();
    expect(crawlers.userAgent).toEqual(SHARE_PICTURE_CRAWLERS_TO_KEEP_OUT);
    for (const agent of ["GPTBot", "CCBot", "Bytespider", "AhrefsBot", "DataForSeoBot"]) {
      expect(crawlers.userAgent).toContain(agent);
    }
    expect(crawlers.disallow).toContain("/og/");
    expect(crawlers).not.toHaveProperty("allow");
  });

  it("gives the AI and SEO crawler group every disallow the wildcard group has", () => {
    const [wildcard, crawlers] = robotsRules();
    for (const path of wildcard.disallow) {
      expect(crawlers.disallow).toContain(path);
    }
    expect(crawlers.disallow).toContain("/contribute");
    expect(crawlers.disallow).toContain("/jpn/contribute");
    expect(crawlers.disallow).toContain(PARAMETER_PATHS);
  });

  it("leaves the wildcard group as it was", () => {
    const [wildcard] = robotsRules();
    expect(wildcard.userAgent).toBe("*");
    expect(wildcard.allow).toEqual(["/", ...PARAMETER_EXCEPTIONS]);
    expect(wildcard.disallow).toEqual([...disallowedPaths(), PARAMETER_PATHS]);
    expect(wildcard.disallow).not.toContain("/og/");
  });

  it("keeps Google out of the translated folders and leaves the other rules in place", () => {
    const [wildcard, , google] = robotsRules();
    expect(google.userAgent).toBe("Googlebot");
    expect(SEARCH_ENGINE_WITHOUT_TRANSLATIONS).toBe("Googlebot");
    const translated = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
    expect(translated.length).toBeGreaterThan(0);
    for (const locale of translated) {
      expect(google.disallow).toContain(`/${locale}/`);
      expect(google.disallow).toContain(`/${locale}$`);
      expect(wildcard.disallow).not.toContain(`/${locale}/`);
      expect(wildcard.disallow).not.toContain(`/${locale}$`);
    }
    expect(google.disallow).not.toContain(`/${DEFAULT_LOCALE}/`);
    expect(google.allow).toEqual(["/", ...PARAMETER_EXCEPTIONS]);
  });

  it("covers every wildcard disallow for Google", () => {
    const [wildcard, , google] = robotsRules();
    const folders = google.disallow.filter((path) => path.endsWith("/") && path.length === 5);
    for (const path of wildcard.disallow) {
      const covered =
        google.disallow.includes(path) || folders.some((folder) => path.startsWith(folder));
      expect(covered, path).toBe(true);
    }
    expect(google.disallow).toContain(PARAMETER_PATHS);
  });
});
