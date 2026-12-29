import { DEFAULT_LOCALE } from "@/i18n/locales";
import { getCommunityPage, getGuide, getNewsItem, listCommunitySections, resolveRefs } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import { ROUTE_SEGMENTS, type RouteSegment } from "@/lib/entity-links";
import { firstGuidePicture } from "@/lib/guide-art";
import { localize } from "@/lib/localize";
import { GAME_NAME, gameName, SITE_NAME } from "@/lib/seo";
import { shopShelves } from "@/lib/shop-stock";
import { VOYAGE_ART_URL } from "@/lib/site";
import { findSystem } from "@/lib/systems";
import type { Entity, EntityRef, Localized, Shop } from "@/types/game-data";
import {
  entityLinkCard,
  headline,
  MOST_SUBJECTS,
  pageLinkCard,
  sceneLinkCard,
  topicScene,
  type EntityPictures,
  type LinkCard,
} from "./link-card";
import { cardPageFor, guideArtFor, pageArtFor } from "./page-art";
import { directorySegment, pageCard, systemCard } from "./pages";
import { findEntity, type CardWords } from "./resolve";

const SHELF_PICTURES = 3;
const PIECES_LOOKED_AT = MOST_SUBJECTS + 3;

const LEADING_CLOTHES: readonly string[] = ["dress", "top"];

function leadsOutfit(entity: Entity): number {
  const at = entity.kind === "clothing" ? LEADING_CLOTHES.indexOf(entity.category) : -1;
  return at < 0 ? LEADING_CLOTHES.length : at;
}

async function iconsOf(refs: readonly EntityRef[], wanted: number): Promise<string[]> {
  if (refs.length === 0) return [];
  const found = (await resolveRefs([...refs])) as Entity[];
  return found
    .filter((entity) => entity.icon)
    .sort((one, other) => leadsOutfit(one) - leadsOutfit(other))
    .flatMap((entity) => entity.icon ?? [])
    .slice(0, wanted);
}

async function shelfIcons(shop: Shop): Promise<string[]> {
  if (shop.keeper || !shop.stock) return [];
  const rows = shopShelves(await getDataTable(shop.stock.table), shop.stock).flatMap((shelf) => shelf.rows);
  const refs = rows.flatMap((row): EntityRef[] => {
    const [item] = Array.isArray(row.item) ? row.item : [];
    const id = typeof item === "object" && item !== null && "ref" in item ? String(item.ref ?? "") : "";
    const kind = id.split(".")[0];
    return id ? [{ id, kind } as EntityRef] : [];
  });
  return iconsOf(refs.slice(0, SHELF_PICTURES * 3), SHELF_PICTURES);
}

async function picturesFor(entity: Entity): Promise<EntityPictures> {
  if (entity.kind === "shop") return { shelf: await shelfIcons(entity).catch(() => []) };
  if (entity.kind === "outfit-set" || (entity.kind === "furniture-set" && !entity.scene)) {
    return { pieces: await iconsOf(entity.pieces.slice(0, PIECES_LOOKED_AT), MOST_SUBJECTS) };
  }
  return {};
}

function written(
  words: CardWords,
  slug: string,
  page: { name: Localized; notes?: Localized },
): LinkCard {
  const body = localize(page.notes, words.locale) || localize(page.notes, DEFAULT_LOCALE);
  const picture = firstGuidePicture(body);
  const topic = topicScene(slug, VOYAGE_ART_URL);
  return sceneLinkCard(titleOf(words, localize(page.name, words.locale)), picture ? [picture.src, topic] : [topic], {
    picky: true,
  });
}

function titleOf({ locale }: CardWords, title: string): string {
  return headline(title, [...new Set([gameName(locale), GAME_NAME])]);
}

const CARD_TITLES: Record<string, string> = { "/tools/discord-bot": "discordBot.title" };

function pageTitle({ t }: CardWords, href: string): string {
  if (CARD_TITLES[href]) return t(CARD_TITLES[href]);
  const segment = directorySegment(href);
  if (segment) return t(`nav.${segment}`);
  const page = pageCard(href);
  return page ? t(page.title) : "";
}

export function homeLinkCard(): LinkCard {
  return pageLinkCard("home", SITE_NAME);
}

async function detailCard(words: CardWords, parts: readonly string[]): Promise<LinkCard | null> {
  const { locale, t } = words;
  const [section, slug, page] = parts;
  if (section === "wiki" && page) {
    const found = await getCommunityPage(slug, page);
    return found ? written(words, page, found) : null;
  }
  if (parts.length !== 2) return null;
  if (section === "wiki") {
    const found = (await listCommunitySections()).find((each) => each.slug === slug);
    return found ? pageLinkCard("guides", found.name) : null;
  }
  if (section === "guides") {
    const guide = await getGuide(slug);
    if (!guide) return null;
    const art = guideArtFor(slug);
    return art ? pageLinkCard(art, titleOf(words, localize(guide.name, locale))) : written(words, slug, guide);
  }
  if (section === "news") {
    const item = await getNewsItem(slug);
    return item ? pageLinkCard("news-item", titleOf(words, localize(item.title, locale) || item.officialTitle)) : null;
  }
  if (section === "systems") return findSystem(slug) ? pageLinkCard("tools", t(systemCard(slug).title)) : null;
  if (!(ROUTE_SEGMENTS as readonly string[]).includes(section)) return null;
  const entity = await findEntity(section as RouteSegment, slug);
  return entity ? entityLinkCard(entity, localize(entity.name, locale), await picturesFor(entity)) : null;
}

export async function linkCard(words: CardWords, href: string): Promise<LinkCard | null> {
  if (href === "/") return homeLinkCard();
  const page = cardPageFor(href);
  const art = pageArtFor(page);
  if (art) {
    const title = pageTitle(words, page);
    return title ? pageLinkCard(art, title) : null;
  }
  return detailCard(words, href.split("/").slice(1));
}
