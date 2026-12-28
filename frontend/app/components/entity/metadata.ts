import { robotsFor, UNINDEXED_ROBOTS } from "@/lib/index-policy";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { DEFAULT_LOCALE, HTML_LANG, type Locale } from "@/i18n/locales";
import { resolveRef, resolveRefs, resolveRefsInOrder } from "@/lib/api";
import { getDataMentions } from "@/lib/data-tables";
import { voices } from "@/i18n/voices";
import type { LeadLine } from "@/lib/lead-line";
import { DETAILS_ROW, rowOf } from "@/lib/source-details";
import { entityPath, isDish as hasDishId } from "@/lib/entity-links";
import { isInspoCard } from "@/lib/inspo";
import { pieceNoun } from "@/lib/piece-noun";
import { localize } from "@/lib/localize";
import { countedIn, listingsFromMentions, sellsForNeighbors } from "@/lib/shop-listing";
import {
  alternatesFor,
  clip,
  fitTitle,
  GAME_NAME,
  gameName,
  shareMeta,
  twitterCard,
} from "@/lib/seo";
import { entityShareImages } from "@/lib/share-picture";
import type { Entity, Neighbor, Recipe } from "@/types/game-data";
import { baseToolOf } from "@/lib/tool-skins";
import { dishMetaSentences } from "./dish-data";
import { writeLine } from "./write-line";
import { exactLead, placedLines, writtenDetails } from "./source-lines";
import {
  dishesSentence,
  feastSentences,
  forageSentences,
  gradeSentences,
  isletSentences,
  meetsOnYourPlanet,
  oreDescription,
  plainMarkup as plain,
  planetoidSentences,
} from "./lead-facts";

const SOURCE_LABELS = new Set(["How to get", "Obtained from"]);
const DISH_LABELS = ["Ingredients", "Dish type", "Cooked in", "Base Strength"];

export function neighborTitleKey(
  entity: Entity,
): "dish.neighborTitle" | "dish.neighborBirthdayTitle" | "dish.neighborGiftsTitle" | null {
  if (entity.kind !== "neighbor") return null;
  const birthday = Boolean(entity.birthday.value);
  const gifts = entity.lovedGifts.length > 0;
  if (birthday && gifts) return "dish.neighborTitle";
  if (birthday) return "dish.neighborBirthdayTitle";
  return gifts ? "dish.neighborGiftsTitle" : null;
}

export function isDish(entity: Entity): boolean {
  return (
    entity.kind === "recipe" &&
    entity.materials.length === 0 &&
    (hasDishId(entity) || (entity.extra ?? []).some((row) => row.label.eng === "Ingredients"))
  );
}
const PIECES_NAMED = 4;
const IDEOGRAPHIC_STOP: ReadonlySet<Locale> = new Set(["chs", "cht", "jpn"]);
const ENDS_SENTENCE = /[.!?。！？…]$/;

function sentence(text: string, stop: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return !flat || ENDS_SENTENCE.test(flat) ? flat : `${flat}${stop}`;
}

function paragraph(texts: readonly string[], locale: Locale): string {
  const stop = IDEOGRAPHIC_STOP.has(locale) ? "。" : ".";
  return texts
    .map((text) => sentence(text, stop))
    .filter(Boolean)
    .join(" ");
}

function leadWithoutBirthday(entity: Neighbor): "npcPlain" | "npcAnywhere" | "neighborPlain" {
  if (entity.role !== "npc") return "neighborPlain";
  return meetsOnYourPlanet(entity) ? "npcPlain" : "npcAnywhere";
}

async function leadSentences(entity: Entity, name: string, locale: Locale): Promise<string[]> {
  const [t, format] = await Promise.all([getTranslations(), getSiteFormatter()]);
  const sells = (price: number | null) =>
    price === null ? "" : t("detail.lead.sells", { price: format.number(price), currency: t("profit.dough") });
  const placeNames = async (refs: Parameters<typeof resolveRefs>[0]) => {
    const places = await resolveRefs(refs);
    const names = [...new Set(places.map((place) => localize(place.name, locale)))];
    return names.length > 0
      ? new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(names)
      : "";
  };
  switch (entity.kind) {
    case "neighbor": {
      const birthday = entity.birthday.value;
      return [
        birthday
          ? t.markup("detail.lead.neighbor", {
              ...plain,
              name,
              date: format.dateTime(new Date(Date.UTC(2024, birthday.month - 1, birthday.day)), {
                month: "long",
                day: "numeric",
                timeZone: "UTC",
              }),
            })
          : t.markup(`detail.lead.${leadWithoutBirthday(entity)}`, { ...plain, name }),
      ];
    }
    case "critter": {
      const places = await placeNames(entity.spawn.flatMap((rule) => rule.biomes));
      return [
        places
          ? t.markup("detail.lead.critter", { ...plain, name, places: () => places })
          : t.markup("detail.lead.critterPlain", {
              ...plain,
              name,
              type: t(`detail.critterNoun.${entity.category}`),
            }),
        sells(entity.sellPrice.value),
      ];
    }
    case "crop":
      return [
        (await gradeSentence(entity, name, locale)) ||
        (entity.seasons.length > 0 && entity.seasons.length < 4
          ? t.markup("detail.lead.cropSeasons", {
              ...plain,
              name,
              seasons: new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(
                entity.seasons.map((season) => t(`season.${season}`)),
              ),
            })
          : t.markup("detail.lead.crop", { ...plain, name })),
        sells(entity.sellPrice.value),
      ];
    case "forage":
      return [
        paragraph((await oreDescription(entity, locale)) ?? (await forageSentences(entity, name, locale)), locale),
        sells(entity.sellPrice.value),
        await dishesSentence(entity, locale),
      ];
    case "clothing":
      return [
        t.markup("detail.lead.clothing", {
          ...plain,
          name,
          noun: t(`detail.clothingNoun.${entity.category}`),
        }),
        sells(entity.sellPrice.value),
      ];
    case "item": {
      const base = await baseToolOf(entity);
      if (base) {
        const tool = localize(base.name, locale);
        return [t.markup("detail.lead.skin", { ...plain, name, tool: () => tool }), sells(entity.sellPrice.value)];
      }
      return [
        t.markup(`detail.lead.item.${entity.category}`, { ...plain, name }),
        sells(entity.sellPrice.value),
      ];
    }
    case "currency":
      return [t.markup("detail.lead.currency", { ...plain, name })];
    case "shop":
      return [t.markup("detail.lead.shop", { ...plain, name })];
    case "banner":
      return [t.markup("detail.lead.banner", { ...plain, name })];
    case "islet":
      return isletSentences(entity, name, locale);
    case "furniture-set":
    case "outfit-set": {
      const pieces = await resolveRefs(entity.pieces);
      const named = pieces.slice(0, PIECES_NAMED).map((piece) => localize(piece.name, locale));
      return [
        t.markup(`detail.lead.${entity.kind}`, { ...plain, name, count: pieces.length }),
        named.length > 0 ? `${t("detail.pieces")}: ${named.join(", ")}` : "",
      ];
    }
    case "furniture": {
      const noun = locale === DEFAULT_LOCALE ? pieceNoun(entity) : null;
      return [
        noun
          ? t.markup(noun.key, { ...plain, name, noun: noun.noun })
          : t.markup(locale === DEFAULT_LOCALE ? "detail.lead.furnitureKind" : "detail.lead.furniture", {
              ...plain,
              name,
              category: t(`furnitureCategory.${entity.category}`).toLowerCase(),
              kind: entity.category,
            }),
        entity.setTheme.value ? t("detail.lead.set", { set: entity.setTheme.value }) : "",
        sells(entity.sellPrice.value),
      ];
    }
    case "recipe": {
      if (isDish(entity)) return dishLead(entity, name, locale);
      const output = entity.output ? await resolveRef(entity.output) : null;
      const made = output ? localize(output.name, locale) : "";
      return [
        made
          ? t.markup("detail.lead.recipe", { ...plain, name, output: () => made })
          : t.markup("detail.lead.recipePlain", { ...plain, name }),
        await materialsSentence(entity, locale, t("detail.materialCount")),
      ];
    }
    case "planetoid":
      return planetoidSentences(entity, name, locale);
  }
}

async function gradeSentence(entity: Entity, name: string, locale: Locale): Promise<string> {
  const said = await gradeSentences(entity, name, locale);
  return said ? paragraph(said, locale) : "";
}

async function dishLead(entity: Recipe, name: string, locale: Locale): Promise<string[]> {
  const feast = await feastSentences(entity, name, locale);
  if (feast.length > 0) return feast;
  const t = await getTranslations();
  return [t.markup("detail.lead.dishPlain", { ...plain, name })];
}

function sameShop(value: string, shop: string): boolean {
  const named = value.split(SHOP_NAME_END)[0].trim();
  return (
    value.startsWith(shop) ||
    named === shop ||
    named.startsWith(`${shop} `) ||
    shop.startsWith(`${named} `)
  );
}

export function sourceSentences(entity: Entity, locale: Locale, soldBy = ""): string[] {
  const rows = entity.extra ?? [];
  const dish = isDish(entity)
    ? DISH_LABELS.flatMap((label) => rows.filter((row) => row.label.eng === label))
    : [];
  const sources = rows.filter(
    (row) => SOURCE_LABELS.has(row.label.eng ?? "") && !(soldBy && sameShop(localize(row.value, locale), soldBy)),
  );
  return [...dish, ...sources].map((row) => `${localize(row.label, locale)}: ${localize(row.value, locale)}`);
}

export function withoutStatedSources(sources: readonly string[], stated: readonly string[]): string[] {
  return sources.filter((source) => {
    const value = source.slice(source.indexOf(": ") + 2).trim();
    return !value || !stated.some((other) => other.includes(value));
  });
}

export function withoutRepeats(sentences: readonly string[], stated: readonly string[]): string[] {
  return sentences.filter((sentence) => !stated.some((other) => other !== sentence && other.includes(sentence)));
}

const SHOP_TABLE = "shops";
const SHOP_NAME_END = /[:：]/;
const PASSING_OFFER = /offer/;
const BOX_CONTENTS = "box-contents";

export interface ShopOffer {
  shop: string;
  section: string;
  price: number | null;
  currency: string;
}

export function shopOffer(
  mentions: Awaited<ReturnType<typeof getDataMentions>>,
  locale: Locale,
): ShopOffer | null {
  const shelf = mentions.find(
    ({ key, section }) =>
      key === SHOP_TABLE &&
      section.id !== BOX_CONTENTS &&
      !PASSING_OFFER.test(section.id) &&
      !sellsForNeighbors(section.id),
  );
  if (!shelf) return null;
  const shop = localize(shelf.section.title, locale).split(SHOP_NAME_END)[0].trim();
  if (!shop) return null;
  const { price, currency } = shelf.rows.find((row) => typeof row.price === "number" && row.price > 0) ?? {};
  const money =
    typeof currency === "object" && currency !== null && !Array.isArray(currency)
      ? countedIn(currency as Parameters<typeof countedIn>[0], locale)
      : "";
  return { shop, section: shelf.section.id, price: typeof price === "number" ? price : null, currency: money };
}

export function shopSentence(
  mentions: Awaited<ReturnType<typeof getDataMentions>>,
  label: string,
  locale: Locale,
  formatNumber: (value: number) => string,
): string {
  const offer = shopOffer(mentions, locale);
  if (!offer) return "";
  const cost = offer.price !== null && offer.currency ? ` (${formatNumber(offer.price)} ${offer.currency})` : "";
  return `${label}: ${offer.shop}${cost}`;
}

const SOURCE_SECTIONS: Record<string, RegExp> = {
  "starsea-call-pools": /^(pool|exchange)-/,
  "neighbor-keepsakes": /./,
  "season-of-snowfall": /keepsakes$/,
  "traffic-quiz": /^prizes$/,
  "rhythm-game": /^after-limit$/,
  "bond-levels": /^bff-gifts$/,
};
const MAX_TABLE_SOURCES = 2;
const DRAWN_FROM_POOL = /^pool-/;
const POOL_EXCHANGE = /^exchange-/;

export function tableSentences(
  mentions: Awaited<ReturnType<typeof getDataMentions>>,
  locale: Locale,
): string[] {
  const found = new Set<string>();
  const drawn = mentions.some((mention) => DRAWN_FROM_POOL.test(mention.section.id));
  for (const mention of mentions) {
    if (!SOURCE_SECTIONS[mention.key]?.test(mention.section.id)) continue;
    if (drawn && POOL_EXCHANGE.test(mention.section.id)) continue;
    const table = localize(mention.title, locale);
    const part = localize(mention.section.title, locale);
    if (table) found.add(part && part !== table ? `${table}: ${part}` : table);
  }
  return [...found].slice(0, MAX_TABLE_SOURCES);
}

async function craftedFrom(entity: Entity, locale: Locale, label: string): Promise<string> {
  if (entity.kind !== "furniture" || !entity.recipe) return "";
  const recipe = await resolveRef(entity.recipe);
  if (!recipe || recipe.kind !== "recipe" || recipe.materials.length === 0) return "";
  const items = await resolveRefsInOrder(recipe.materials.map((material) => material.item));
  const parts = recipe.materials.map((material, index) => {
    const item = items[index];
    return item ? `${material.qty} × ${localize(item.name, locale)}` : "";
  });
  return parts.every(Boolean) ? `${label}: ${parts.join(", ")}` : "";
}

const WITH_SOURCES: ReadonlySet<Entity["kind"]> = new Set([
  "furniture",
  "clothing",
  "recipe",
  "forage",
  "item",
]);

async function writeLines(lines: readonly LeadLine[], locale: Locale): Promise<string[]> {
  const spoken = await voices(locale);
  return lines.map((line) => writeLine(line, spoken, locale)).filter(Boolean);
}

async function exactSentences(
  entity: Entity,
  mentions: Awaited<ReturnType<typeof getDataMentions>>,
  locale: Locale,
): Promise<string[]> {
  const details = rowOf(entity, DETAILS_ROW)?.value[locale] ? writtenDetails(entity) : [];
  if (details.length > 0) return writeLines(details, locale);
  if (entity.kind === "furniture" || entity.kind === "clothing") {
    return writeLines((await exactLead(entity, mentions))?.lines ?? [], locale);
  }
  return entity.kind === "forage" ? writeLines(placedLines(entity), locale) : [];
}

async function obtainedSentences(
  entity: Entity,
  locale: Locale,
): Promise<{ sentences: string[]; soldBy: string; forNeighbors: string; exact: string[] }> {
  if (!WITH_SOURCES.has(entity.kind)) return { sentences: [], soldBy: "", forNeighbors: "", exact: [] };
  const [t, format, mentions] = await Promise.all([
    getTranslations(),
    getSiteFormatter(),
    getDataMentions(entity.id),
  ]);
  const soldBy = shopOffer(mentions, locale)?.shop ?? "";
  const exact = await exactSentences(entity, mentions, locale);
  const neighborLine = soldBy
    ? undefined
    : listingsFromMentions(entity.id, mentions, locale).find((listing) => sellsForNeighbors(listing.sectionId));
  return {
    sentences: [
      shopSentence(mentions, t("itemFinder.types.shop"), locale, (value) => format.number(value)),
      await craftedFrom(entity, locale, t("itemFinder.types.craft")),
      ...(exact.length > 0 ? [] : tableSentences(mentions, locale)),
    ],
    soldBy,
    exact,
    forNeighbors: neighborLine
      ? t.markup("detail.soldForNeighbors", {
          shop: () => neighborLine.shop,
          price: format.number(neighborLine.price),
          currency: neighborLine.currency,
          terms: "",
        })
      : "",
  };
}

export async function entityDescription(entity: Entity, locale: Locale): Promise<string> {
  const name = localize(entity.name, locale);
  const [[first, ...all], found] = await Promise.all([
    leadSentences(entity, name, locale),
    obtainedSentences(entity, locale),
  ]);
  const [shop = "", ...obtained] = found.sentences;
  const statesDeposits = entity.kind === "forage" && (await oreDescription(entity, locale)) !== null;
  const sources = statesDeposits || found.exact.length > 0 ? [] : sourceSentences(entity, locale, found.soldBy);
  const kept = withoutRepeats(obtained, sources);
  const written = entity.description[locale] ?? "";
  return paragraph(
    [first, shop, ...found.exact, ...kept, ...withoutStatedSources(sources, kept), found.forNeighbors, ...all, written],
    locale,
  );
}

function dishIngredients(entity: Recipe, locale: Locale): string {
  return localize(
    entity.extra?.find((row) => row.label.eng === DISH_LABELS[0])?.value,
    locale,
  ).trim();
}

export async function dishDescription(entity: Recipe, name: string, locale: Locale): Promise<string> {
  const t = await getTranslations();
  const ingredients = dishIngredients(entity, locale);
  return [
    ...(ingredients ? [t("dish.metaLead", { name, ingredients })] : await dishLead(entity, name, locale)),
    ...(entity.dish ? await dishMetaSentences(entity.dish, locale) : []),
    ...(rowOf(entity, DETAILS_ROW)?.value[locale] ? await writeLines(writtenDetails(entity), locale) : []),
  ].join(IDEOGRAPHIC_STOP.has(locale) ? "" : " ");
}

async function materialsSentence(entity: Recipe, locale: Locale, label: string): Promise<string> {
  const items = await resolveRefsInOrder(entity.materials.map((material) => material.item));
  const parts = entity.materials.map((material, index) => {
    const item = items[index];
    return item ? `${material.qty} × ${localize(item.name, locale)}` : "";
  });
  return parts.length > 0 && parts.every(Boolean) ? `${label}: ${parts.join(", ")}` : "";
}

export async function entityMetadata(entity: Entity | null): Promise<Metadata> {
  if (!entity) return {};
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const name = localize(entity.name, locale);
  const kind =
    entity.kind === "critter"
      ? t(`critterCategory.${entity.category}`)
      : t(`kinds.${entity.kind}`);
  const dish = entity.kind === "recipe" && isDish(entity);
  const crafted = entity.kind === "recipe" && entity.materials.length > 0;
  const summary = clip(
    dish
      ? await dishDescription(entity as Recipe, name, locale)
      : await entityDescription(entity, locale),
  );
  const neighborKey = neighborTitleKey(entity);
  const skinBase = await baseToolOf(entity);
  const ingredients =
    dish && locale === DEFAULT_LOCALE ? dishIngredients(entity as Recipe, locale) : "";
  const searchTitle = ingredients
    ? t("dish.searchTitle", { game: GAME_NAME, name, ingredients })
    : "";
  const { title, shown } = searchTitle
    ? { title: { absolute: searchTitle }, shown: searchTitle }
    : fitTitle(
      dish
        ? t("dish.metaTitle", { name })
        : crafted
          ? t("dish.craftTitle", { name })
          : entity.kind === "furniture" && entity.recipe
            ? t("dish.getCraftTitle", { name })
            : entity.kind === "furniture" || entity.kind === "clothing"
              ? t("dish.getTitle", { name })
              : neighborKey
                ? t(neighborKey, { name })
                : skinBase
                  ? t("detail.skinTitle", { name, tool: localize(skinBase.name, locale) })
                  : entity.kind === "forage"
                    ? t("dish.findTitle", { name })
                  : `${name} (${kind})`,
      gameName(locale),
    );
  const href = entityPath(entity);
  const images = await entityShareImages(entity, name);
  const openGraph = shareMeta(locale, { title: shown, description: summary, href, images });
  return {
    title,
    description: summary,
    alternates: alternatesFor(href, locale),
    openGraph,
    twitter: twitterCard(openGraph.images),
    robots: isInspoCard(entity) ? UNINDEXED_ROBOTS : robotsFor(href, locale),
  };
}
