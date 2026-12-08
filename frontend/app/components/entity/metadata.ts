import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { resolveRef } from "@/lib/api";
import { getDataMentions } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import {
  alternatesFor,
  clip,
  entityShare,
  fitTitle,
  shareMeta,
} from "@/lib/seo";
import type { Entity } from "@/types/game-data";

const SOURCE_LABELS = new Set(["How to get", "Obtained from"]);
const DISH_LABELS = ["Ingredients", "Dish type", "Cooked in", "Base Strength"];

export function isDish(entity: Entity): boolean {
  return (
    entity.kind === "recipe" &&
    entity.materials.length === 0 &&
    (entity.extra ?? []).some((row) => row.label.eng === "Ingredients")
  );
}
const IDEOGRAPHIC_STOP: ReadonlySet<Locale> = new Set(["chs", "cht", "jpn"]);
const ENDS_SENTENCE = /[.!?。！？…]$/;
const plain = { b: (chunks: string) => chunks, i: (chunks: string) => chunks };

function sentence(text: string, stop: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return !flat || ENDS_SENTENCE.test(flat) ? flat : `${flat}${stop}`;
}

async function leadSentences(entity: Entity, name: string, locale: Locale): Promise<string[]> {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const sells = (price: number | null) =>
    price === null ? "" : t("detail.lead.sells", { price: format.number(price) });
  switch (entity.kind) {
    case "neighbor": {
      const birthday = entity.birthday.value;
      return [
        t.markup("detail.lead.neighborPlain", { ...plain, name }),
        birthday
          ? t("detail.lead.birthday", {
              date: format.dateTime(new Date(Date.UTC(2024, birthday.month - 1, birthday.day)), {
                month: "long",
                day: "numeric",
                timeZone: "UTC",
              }),
            })
          : "",
      ];
    }
    case "critter":
      return [
        t.markup("detail.lead.critter", {
          ...plain,
          name,
          type: t(`detail.critterNoun.${entity.category}`),
        }),
        sells(entity.sellPrice.value),
      ];
    case "crop":
      return [
        t.markup("detail.lead.crop", { ...plain, name }),
        entity.seasons.length > 0 && entity.seasons.length < 4
          ? t("detail.lead.plantIn", {
              seasons: new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(
                entity.seasons.map((season) => t(`season.${season}`)),
              ),
            })
          : "",
        sells(entity.sellPrice.value),
      ];
    case "forage":
      return [t.markup("detail.lead.forage", { ...plain, name }), sells(entity.sellPrice.value)];
    case "clothing":
      return [
        t.markup("detail.lead.clothing", {
          ...plain,
          name,
          category: t(`clothingCategory.${entity.category}`).toLowerCase(),
        }),
        sells(entity.sellPrice.value),
      ];
    case "furniture": {
      const buyPrice = entity.buyPrice?.value ?? null;
      return [
        t.markup("detail.lead.furniture", {
          ...plain,
          name,
          category: t(`furnitureCategory.${entity.category}`).toLowerCase(),
        }),
        entity.setTheme.value ? t("detail.lead.set", { set: entity.setTheme.value }) : "",
        buyPrice === null ? "" : `${t("detail.buyPrice")}: ${format.number(buyPrice)}`,
        sells(entity.sellPrice.value),
      ];
    }
    case "recipe": {
      const output = entity.output ? await resolveRef(entity.output) : null;
      const made = output ? localize(output.name, locale) : "";
      return [
        t.markup(isDish(entity) ? "detail.lead.dish" : "detail.lead.recipe", { ...plain, name }),
        made ? t.markup("detail.lead.makes", { output: () => made }) : "",
      ];
    }
    case "planetoid":
      return [
        entity.biome === "unknown"
          ? t.markup("detail.lead.planetoidPlain", { ...plain, name })
          : t.markup("detail.lead.planetoid", {
              ...plain,
              name,
              biome: t(`biome.${entity.biome}`).toLowerCase(),
            }),
      ];
  }
}

function sourceSentences(entity: Entity, locale: Locale): string[] {
  const rows = entity.extra ?? [];
  const dish = isDish(entity)
    ? DISH_LABELS.flatMap((label) => rows.filter((row) => row.label.eng === label))
    : [];
  return [...dish, ...rows.filter((row) => SOURCE_LABELS.has(row.label.eng ?? ""))].map(
    (row) => `${localize(row.label, locale)}: ${localize(row.value, locale)}`,
  );
}

const SHOP_TABLE = "shops";
const SHOP_NAME_END = /[:：]/;
const PASSING_OFFER = /offer/;

export function shopSentence(
  mentions: Awaited<ReturnType<typeof getDataMentions>>,
  label: string,
  locale: Locale,
  formatNumber: (value: number) => string,
): string {
  const shelf = mentions.find(
    (mention) => mention.key === SHOP_TABLE && !PASSING_OFFER.test(mention.section.id),
  );
  if (!shelf) return "";
  const shop = localize(shelf.section.title, locale).split(SHOP_NAME_END)[0].trim();
  if (!shop) return "";
  const { price, currency } = shelf.rows[0] ?? {};
  const money =
    typeof currency === "object" && currency !== null && !Array.isArray(currency)
      ? localize(currency as Parameters<typeof localize>[0], locale)
      : "";
  const cost = typeof price === "number" && money ? ` (${formatNumber(price)} ${money})` : "";
  return `${label}: ${shop}${cost}`;
}

async function soldAt(entity: Entity, locale: Locale): Promise<string> {
  if (entity.kind !== "furniture" && entity.kind !== "clothing") return "";
  const [t, format, mentions] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getDataMentions(entity.id),
  ]);
  return shopSentence(mentions, t("itemFinder.types.shop"), locale, (value) => format.number(value));
}

export async function entityDescription(entity: Entity, locale: Locale): Promise<string> {
  const name = localize(entity.name, locale);
  const [[first, ...all], shop, t] = await Promise.all([
    leadSentences(entity, name, locale),
    soldAt(entity, locale),
    getTranslations(),
  ]);
  const shopPrice = `${t("detail.buyPrice")}:`;
  const facts = shop ? all.filter((fact) => !fact.startsWith(shopPrice)) : all;
  const written = entity.description[locale] ?? "";
  const stop = IDEOGRAPHIC_STOP.has(locale) ? "。" : ".";
  return [first, shop, ...sourceSentences(entity, locale), ...facts, written]
    .map((text) => sentence(text, stop))
    .filter(Boolean)
    .join(" ");
}

export async function entityMetadata(entity: Entity | null): Promise<Metadata> {
  if (!entity) return {};
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const name = localize(entity.name, locale);
  const kind =
    entity.kind === "critter"
      ? t(`critterCategory.${entity.category}`)
      : t(`kinds.${entity.kind}`);
  const summary = clip(await entityDescription(entity, locale));
  const { title, shown } = fitTitle(`${name} (${kind})`);
  const href = entityHref(entity);
  const share = entityShare(entity.icon, name);
  return {
    title,
    description: summary,
    alternates: alternatesFor(href, locale),
    openGraph: shareMeta(locale, {
      title: shown,
      description: summary,
      href,
      images: share.images,
    }),
    twitter: { card: share.card },
  };
}
