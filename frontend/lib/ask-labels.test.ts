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
  taste: ["detail.taste"],
};

const PLAIN_KINDS = [
  "neighbor",
  "critter",
  "crop",
  "forage",
  "furniture",
  "clothing",
  "recipe",
  "planetoid",
  "currency",
  "shop",
  "banner",
  "furniture-set",
  "outfit-set",
  "item",
  "islet",
  "guide",
];
const GROUPS: Record<string, string[]> = {
  ...Object.fromEntries(PLAIN_KINDS.map((kind) => [kind, [`kindsPlural.${kind}`, `kinds.${kind}`]])),
  fish: ["detail.fishGroup", "critterCategory.fish"],
  bug: ["detail.bugGroup", "critterCategory.bug"],
  animal: ["detail.critterGroup", "critterCategory.critter"],
  dish: ["crafting.types.dish", "profit.categories.dish"],
  hexia: ["galaxy.hexia"],
  taffeh: ["galaxy.taffeh"],
};

const ALIASES: Record<string, Record<string, string[]>> = {
  banner: {
    eng: ["banners", "banner", "Starsea Call banners", "Starsea Call events", "gacha banners", "gacha pools", "pools", "pool"],
    chs: ["卡池"],
    cht: ["卡池"],
    jpn: ["ガチャ"],
    kor: ["뽑기"],
  },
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

function groups(): Record<string, Record<string, string[]>> {
  const out: Record<string, Record<string, string[]>> = {};
  for (const [group, paths] of Object.entries(GROUPS)) {
    out[group] = {};
    for (const locale of LOCALES) {
      const aliases = ALIASES[group]?.[locale] ?? [];
      out[group][locale] = Array.from(new Set([...paths.map((path) => message(locale, path)), ...aliases]));
    }
  }
  return out;
}

function phrases(): Record<string, Record<string, string>> {
  return {
    giftLists: Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "askSite.giftLists")])),
    "taste.sweet": Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "detail.tastes.sweet")])),
    "taste.savory": Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "detail.tastes.savory")])),
    bannersNow: Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "bannerStatus.current")])),
    bannersAlways: Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "bannerStatus.permanent")])),
    "dishPrice.low": Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "data.dishPriceLow")])),
    "dishPrice.high": Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "data.dishPriceHigh")])),
    "dishPrice.note": Object.fromEntries(LOCALES.map((locale) => [locale, message(locale, "data.dishPriceNote")])),
  };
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
    writeFileSync(SHARED, `${JSON.stringify(
        { labels: labels(), groups: groups(), phrases: phrases(), dates: dates(), hello: hello() },
        null,
        2,
      )}\n`);
  }
  const shared = JSON.parse(readFileSync(SHARED, "utf8"));

  it("match the interface text in every language", () => {
    expect(shared.labels).toEqual(labels());
    expect(shared.groups).toEqual(groups());
    expect(shared.phrases).toEqual(phrases());
    expect(shared.hello).toEqual(hello());
  }, 120_000);

  it("carry a day pattern for every month in every language", () => {
    for (const locale of LOCALES) {
      expect(shared.dates[locale]).toHaveLength(12);
      for (const pattern of shared.dates[locale]) expect(pattern).toContain("{day}");
    }
  });
});
