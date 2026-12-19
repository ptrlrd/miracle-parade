import { createTranslator } from "next-intl";
import { formatterFor } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import { messagesFor } from "@/i18n/messages";
import {
  getCommunityPage,
  getEntity,
  getGuide,
  getNewsItem,
  listEntities,
  resolveRefs,
  sectionCounts,
} from "@/lib/api";
import { getDataMentions, getDataTable } from "@/lib/data-tables";
import { inSegment, ROUTE_SEGMENTS, SEGMENT_KINDS, type RouteSegment } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { listingsFromMentions } from "@/lib/shop-listing";
import { gameName, SITE_NAME } from "@/lib/seo";
import { findSystem } from "@/lib/systems";
import type { Entity } from "@/types/game-data";
import {
  cardPictureUrl,
  entityCard,
  MAX_PICTURES,
  refsToResolve,
  textCard,
  type CardContext,
  type CardModel,
  type CardPicture,
  type Translate,
} from "./model";
import { directorySegment, MOBAI_PICTURE, pageCard, SEGMENT_TONE, systemCard, type PageCard } from "./pages";

export interface CardWords {
  t: Translate;
  locale: Locale;
}

export async function cardWords(locale: Locale): Promise<CardWords> {
  const messages = await messagesFor(locale);
  const translate = createTranslator({ locale, messages });
  const t: Translate = (key, values) => {
    try {
      return (translate as unknown as Translate)(key, values);
    } catch {
      return "";
    }
  };
  return { t, locale };
}

function context(
  words: CardWords,
  resolved: ReadonlyMap<string, Entity>,
  listings: CardContext["listings"] = [],
): CardContext {
  const format = formatterFor(words.locale);
  return {
    locale: words.locale,
    t: words.t,
    number: (value) => format.number(value),
    date: (month, day) =>
      format.dateTime(new Date(Date.UTC(2024, month - 1, day)), { month: "long", day: "numeric", timeZone: "UTC" }),
    resolved,
    listings,
  };
}

export function homeCard({ t, locale }: CardWords): CardModel {
  return textCard({
    tone: "home",
    eyebrow: t("shareCard.tagline", { game: gameName(locale) }),
    title: SITE_NAME,
    summary: t("home.heroLead"),
    art: { kind: "logo" },
  });
}

function fromPage(words: CardWords, page: PageCard): CardModel | null {
  const title = words.t(page.title);
  if (!title) return null;
  return textCard({
    tone: page.tone,
    eyebrow: words.t(page.eyebrow),
    title,
    summary: words.t(page.summary),
    art: page.art === "mobai" ? { kind: "picture", src: MOBAI_PICTURE } : { kind: "drawn", name: page.art },
  });
}

async function findEntity(segment: RouteSegment, slug: string): Promise<Entity | null> {
  for (const kind of SEGMENT_KINDS[segment]) {
    const found = await getEntity(kind, slug);
    if (found) return found as Entity;
  }
  return null;
}

async function entityModel(words: CardWords, entity: Entity): Promise<CardModel> {
  const refs = refsToResolve(entity);
  const resolved = refs.length > 0 ? await resolveRefs(refs).catch(() => []) : [];
  const sold = entity.kind === "furniture" || entity.kind === "item";
  const mentions = sold ? await getDataMentions(entity.id).catch(() => []) : [];
  return entityCard(
    entity,
    context(
      words,
      new Map(resolved.map((found) => [found.id, found])),
      listingsFromMentions(entity.id, mentions, words.locale),
    ),
  );
}

async function directoryModel(words: CardWords, segment: RouteSegment): Promise<CardModel> {
  const kinds = SEGMENT_KINDS[segment];
  const [lists, counts] = await Promise.all([
    Promise.all(kinds.map((kind) => listEntities(kind, { limit: 24 }).catch(() => []))),
    sectionCounts().catch(() => ({}) as Record<string, number>),
  ]);
  const entities = (lists.flat() as Entity[]).filter((entity) => inSegment(segment, entity));
  const pictures = entities
    .flatMap((entity): CardPicture[] => {
      const src = cardPictureUrl(entity.icon);
      return src ? [{ src, label: localize(entity.name, words.locale) }] : [];
    })
    .slice(0, MAX_PICTURES);
  const count = (counts as Partial<Record<RouteSegment, number>>)[segment];
  return textCard({
    tone: SEGMENT_TONE[segment],
    eyebrow: count ? words.t("home.pages", { count }) : words.t("shareCard.wiki"),
    title: words.t(`nav.${segment}`),
    summary: words.t(`browse.directories.${segment}.intro`),
    art: pictures.length > 0 ? { kind: "pictures", pictures } : { kind: "logo" },
  });
}

export async function cardModel(words: CardWords, href: string): Promise<CardModel | null> {
  if (href === "/") return homeCard(words);
  const parts = href.split("/").slice(1);
  const { t, locale } = words;
  if (parts.length === 2 && (ROUTE_SEGMENTS as readonly string[]).includes(parts[0])) {
    const entity = await findEntity(parts[0] as RouteSegment, parts[1]);
    return entity ? entityModel(words, entity) : null;
  }
  if (parts.length === 2 && parts[0] === "guides") {
    const guide = await getGuide(parts[1]);
    if (guide) {
      return textCard({
        tone: "guides",
        eyebrow: t("kinds.guide"),
        title: localize(guide.name, locale),
        summary: localize(guide.description, locale),
        art: { kind: "drawn", name: "book" },
      });
    }
  }
  if (parts.length === 2 && parts[0] === "systems" && findSystem(parts[1])) {
    return fromPage(words, systemCard(parts[1]));
  }
  if (parts.length === 2 && parts[0] === "data") {
    const table = await getDataTable(parts[1]);
    if (table) {
      return textCard({
        tone: "tools",
        eyebrow: t("nav.data"),
        title: localize(table.title, locale),
        summary: localize(table.intro, locale),
        art: { kind: "drawn", name: "book" },
      });
    }
  }
  if (parts.length === 2 && parts[0] === "news") {
    const item = await getNewsItem(parts[1]);
    if (item) {
      return textCard({
        tone: "guides",
        eyebrow: t("nav.news"),
        title: localize(item.title, locale) || item.officialTitle,
        summary: localize(item.summary, locale),
        art: { kind: "drawn", name: "megaphone" },
      });
    }
  }
  if (parts.length === 3 && parts[0] === "wiki") {
    const page = await getCommunityPage(parts[1], parts[2]);
    if (page) {
      return textCard({
        tone: "guides",
        eyebrow: t("kinds.page"),
        title: localize(page.name, locale),
        summary: localize(page.description, locale),
        art: { kind: "drawn", name: "book" },
      });
    }
  }
  const segment = directorySegment(href);
  if (segment) return directoryModel(words, segment);
  const page = pageCard(href);
  return page ? fromPage(words, page) : null;
}
