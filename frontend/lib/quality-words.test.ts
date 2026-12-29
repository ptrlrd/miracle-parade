import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";

interface Words {
  common: { tiers: { rare: string; stellar: string } };
  recipeFinder: { gradeRare: string; gradeStellar: string };
}

describe("quality names", () => {
  it.each([...LOCALES])("read the same in the recipe finder as everywhere else (%s)", (locale) => {
    const words = JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8")) as Words;
    expect(words.recipeFinder.gradeRare).toBe(words.common.tiers.rare);
    expect(words.recipeFinder.gradeStellar).toBe(words.common.tiers.stellar);
  });
});
