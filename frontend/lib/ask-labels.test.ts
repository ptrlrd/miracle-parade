import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HTML_LANG, LOCALES } from "@/i18n/locales";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHARED = join(HERE, "..", "..", "backend", "app", "ask_labels.json");

const FIELDS: Record<string, string[]> = {
  birthday: ["detail.birthday", "browse.labels.birthday"],
  lovedGifts: ["detail.lovedGifts", "browse.labels.loved", "askSite.starters.gifts"],
  likedGifts: ["detail.likedGifts", "browse.labels.liked"],
  dislikedGifts: ["detail.dislikedGifts", "browse.labels.disliked"],
  sellPrice: ["detail.sellPrice"],
  buyPrice: ["detail.buyPrice"],
  size: ["detail.size"],
  rarity: ["detail.rarity"],
  materials: ["browse.labels.materials", "crafting.materials"],
  where: ["browse.labels.where", "detail.where", "detail.acquisition.critter", "askSite.starters.where"],
  ingredients: ["askSite.starters.ingredients"],
  creatureClass: ["detail.countsAs"],
  cooksInto: ["relation.cooksInto"],
};

function message(locale: string, path: string): string {
  const messages = JSON.parse(readFileSync(join(HERE, "..", "messages", `${locale}.json`), "utf8"));
  const found = path.split(".").reduce((at, key) => (at && typeof at === "object" ? at[key] : undefined), messages);
  if (typeof found !== "string") throw new Error(`${locale}: ${path} is missing`);
  return found.replace(/\{[a-z]+\}/gi, " ").replace(/\s+/g, " ").trim();
}

function labels(): Record<string, Record<string, string[]>> {
  const out: Record<string, Record<string, string[]>> = {};
  for (const [field, paths] of Object.entries(FIELDS)) {
    out[field] = {};
    for (const locale of LOCALES) {
      out[field][locale] = Array.from(new Set(paths.map((path) => message(locale, path))));
    }
  }
  return out;
}

function dates(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const locale of LOCALES) {
    const format = new Intl.DateTimeFormat(HTML_LANG[locale], { month: "long", day: "numeric", timeZone: "UTC" });
    out[locale] = Array.from({ length: 12 }, (_, month) =>
      format
        .formatToParts(new Date(Date.UTC(2024, month, 22)))
        .map((part) => (part.type === "day" ? "{day}" : part.value))
        .join(""),
    );
  }
  return out;
}

function hello(): Record<string, string> {
  return Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "askSite.hello")]));
}

describe("the field labels the question helper shares with the backend", () => {
  if (process.env.UPDATE_ASK_LABELS) {
    writeFileSync(SHARED, `${JSON.stringify({ labels: labels(), dates: dates(), hello: hello() }, null, 2)}\n`);
  }
  const shared = JSON.parse(readFileSync(SHARED, "utf8"));

  it("match the interface text in every language", () => {
    expect(shared.labels).toEqual(labels());
    expect(shared.hello).toEqual(hello());
  });

  it("carry a day pattern for every month in every language", () => {
    for (const locale of LOCALES) {
      expect(shared.dates[locale]).toHaveLength(12);
      for (const pattern of shared.dates[locale]) expect(pattern).toContain("{day}");
    }
  });
});
