import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import { catalogProblems, flatten, missingEntries } from "@/scripts/message-catalog.mjs";
import { DEFAULT_LOCALE, HTML_LANG, isLocale, LOCALE_NAMES, LOCALES, OG_LOCALE, type Locale } from "./locales";
import { createTranslator } from "next-intl";
import { englishFallback, mergeMessages, messagesFor, type MessageTree } from "./messages";

vi.setConfig({ testTimeout: 60_000 });

const FOLDER = join(__dirname, "..", "messages");
const REQUIRED = ["site", "nav", "theme", "home", "kinds", "kindsPlural", "notFound"];
const FULLY_TRANSLATED_CHROME = ["jpn"];

const files = readdirSync(FOLDER).filter((name) => name.endsWith(".json"));
const catalogs = files
  .map((name) => name.replace(/\.json$/, ""))
  .filter((code) => code !== DEFAULT_LOCALE)
  .map((code) => ({
    code,
    catalog: JSON.parse(readFileSync(join(FOLDER, `${code}.json`), "utf8")) as MessageTree,
  }));

describe("locales", () => {
  it("lists the fifteen game languages, English first", () => {
    expect(LOCALES).toHaveLength(15);
    expect(LOCALES[0]).toBe("eng");
    expect(new Set(LOCALES).size).toBe(15);
  });

  it("gives every locale a distinct HTML language, share locale and name", () => {
    for (const table of [HTML_LANG, OG_LOCALE, LOCALE_NAMES]) {
      expect(Object.keys(table).sort()).toEqual([...LOCALES].sort());
      expect(new Set(Object.values(table)).size).toBe(15);
    }
  });

  it("has message files only for known locales", () => {
    expect(files.map((name) => name.replace(/\.json$/, "")).filter((code) => !isLocale(code))).toEqual([]);
    expect(files).toContain("eng.json");
  });
});

describe("English message catalog", () => {
  it("has well-formed placeholders, plurals and tags", () => {
    expect(catalogProblems(eng, eng)).toEqual([]);
  });
});

describe("an English sentence in a language that lacks it", () => {
  const plurals = Object.entries(flatten(eng) as Record<string, string>).filter(([, text]) =>
    /,\s*plural\s*,/.test(text),
  );

  it("follows the English plural rules, not those of the page", () => {
    const messages = englishFallback(eng) as typeof eng;
    const t = createTranslator({ locale: "ru" as Locale, messages, namespace: "marketBoard.planetScan" });
    expect([1, 21, 51].map((count) => t("stock", { count }))).toEqual([
      "1 item in the shop",
      "21 items in the shop",
      "51 items in the shop",
    ]);
  });

  it("keeps no plural that another language would read differently", () => {
    const fallback = flatten(englishFallback(eng)) as Record<string, string>;
    expect(plurals.length).toBeGreaterThan(100);
    for (const [key, text] of plurals) {
      expect(fallback[key], key).not.toMatch(/(?:,\s*plural\s*,|\})\s*one\s*\{/);
      expect(fallback[key].match(/=1\s*\{/g)?.length, key).toBe(text.match(/(?:one|=1)\s*\{/g)?.length);
    }
    expect(catalogProblems(eng, englishFallback(eng))).toEqual([]);
  });
});

describe.each(catalogs)("$code message catalog", ({ code, catalog }) => {
  const missing = Object.keys(missingEntries(eng, catalog));

  it("has no keys English lacks and keeps placeholders, plurals, selects and tags", () => {
    expect(catalogProblems(eng, catalog)).toEqual([]);
  });

  it("has no empty text and no text copied over a group", () => {
    const source = flatten(eng);
    const bad = Object.entries(flatten(catalog)).filter(
      ([key, value]) => typeof value !== "string" || typeof source[key] !== "string" || !value.trim(),
    );
    expect(bad).toEqual([]);
  });

  it.runIf(FULLY_TRANSLATED_CHROME.includes(code))(
    "fully translates the home page and site chrome",
    () => {
      const gaps = missing.filter(
        (key) => REQUIRED.includes(key.split(".")[0]) && key !== "site.name",
      );
      expect(gaps).toEqual([]);
    },
  );

  it("reports what still falls back to English", () => {
    const total = Object.keys(flatten(eng)).length;
    if (missing.length > 0) {
      console.info(`${code}.json: ${missing.length} of ${total} keys fall back to English`);
    }
    expect(missing.length).toBeLessThan(total);
  });
});

describe("message loading", () => {
  it("serves English as it is", async () => {
    expect(await messagesFor("eng")).toBe(eng);
  });

  it("fills every key a locale lacks from English", async () => {
    const japanese = await messagesFor("jpn");
    expect(Object.keys(flatten(japanese))).toEqual(Object.keys(flatten(eng)));
    expect(japanese.nav.home).not.toBe(eng.nav.home);
    expect(japanese.site.name).toBe(eng.site.name);
  });

  it("serves English for a locale with no file", async () => {
    const absent = LOCALES.find((code) => !files.includes(`${code}.json`));
    if (absent) expect(await messagesFor(absent)).toBe(eng);
  });

  it("ignores empty text, unknown shapes and keeps untouched branches", () => {
    const base = { a: "A", group: { b: "B", c: "C" } };
    const merged = mergeMessages(base, { a: "", group: { b: "ベ" }, extra: "x" } as MessageTree);
    expect(merged).toEqual({ a: "A", group: { b: "ベ", c: "C" } });
    expect(mergeMessages(base, { group: "flat" } as MessageTree)).toEqual(base);
  });
});

describe("own message values", () => {
  it("tells a locale's own value from a fallback", async () => {
    const { hasOwnMessage, hasOwnValue } = await import("./messages");
    expect(hasOwnValue({ a: { b: "x" } }, "a.b")).toBe(true);
    expect(hasOwnValue({ a: { b: "" } }, "a.b")).toBe(false);
    expect(hasOwnValue({ a: {} }, "a.b")).toBe(false);
    expect(hasOwnValue({ a: "x" }, "a.b.c")).toBe(false);
    expect(await hasOwnMessage("eng", "browse.metaDescriptions.gallery")).toBe(true);
    expect(await hasOwnMessage("fra", "browse.metaDescriptions.noSuchEntry")).toBe(false);
    expect(await hasOwnMessage("fra", "site.name")).toBe(true);
  });
});
