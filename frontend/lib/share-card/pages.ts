import type { DrawnName } from "@/app/components/icons/drawn";
import { isDrawn } from "@/app/components/icons/drawn";
import { ROUTE_SEGMENTS, type RouteSegment } from "@/lib/entity-links";
import { TOOL_LINKS } from "@/lib/tool-links";
import type { CardTone } from "./model";

export const MOBAI_PICTURE = "https://cdn.miracleparade.com/icons/full/1007Npc_Mobai_s.png";

export interface PageCard {
  title: string;
  summary: string;
  eyebrow: string;
  tone: CardTone;
  art: DrawnName | "mobai";
}

const UNDRAWN_TOOL_ART: Record<string, DrawnName> = {
  market: "coins",
  calendar: "hourglass",
  data: "book",
  systems: "museum",
};

function toolArt(art: string): DrawnName | "mobai" {
  if (art === "mobai") return "mobai";
  if (isDrawn(art)) return art;
  return UNDRAWN_TOOL_ART[art] ?? "planet";
}

const TOOL_PAGES: Record<string, PageCard> = Object.fromEntries(
  TOOL_LINKS.map((tool) => [
    tool.href,
    {
      title: `toolsPage.items.${tool.key}.title`,
      summary: `toolsPage.items.${tool.key}.body`,
      eyebrow: "shareCard.tool",
      tone: "tools",
      art: toolArt(tool.art),
    } satisfies PageCard,
  ]),
);

const SITE_PAGES: Record<string, PageCard> = {
  "/tools": { title: "toolsPage.title", summary: "toolsPage.lead", eyebrow: "shareCard.wiki", tone: "tools", art: "hammer" },
  "/guides": { title: "nav.guides", summary: "guides.lead", eyebrow: "shareCard.wiki", tone: "guides", art: "book" },
  "/news": { title: "nav.news", summary: "news.lead", eyebrow: "shareCard.wiki", tone: "guides", art: "megaphone" },
  "/changelog": { title: "nav.changelog", summary: "changes.lead", eyebrow: "shareCard.wiki", tone: "guides", art: "sprout" },
  "/about": { title: "about.title", summary: "about.description", eyebrow: "shareCard.wiki", tone: "home", art: "planet" },
  "/developers": { title: "developers.title", summary: "developers.lead", eyebrow: "shareCard.wiki", tone: "tools", art: "code" },
  "/developers/icons": { title: "iconIndex.pageTitle", summary: "iconIndex.lead", eyebrow: "shareCard.wiki", tone: "tools", art: "code" },
  "/images": { title: "images.title", summary: "images.lead", eyebrow: "shareCard.wiki", tone: "guides", art: "museum" },
  "/wiki": { title: "nav.wiki", summary: "wiki.lead", eyebrow: "shareCard.wiki", tone: "guides", art: "book" },
  "/minicorner/outfits": { title: "outfitPosts.title", summary: "outfitPosts.lead", eyebrow: "shareCard.tool", tone: "tools", art: "mannequin" },
  "/recipes/by-chef-level": { title: "chefLevels.title", summary: "chefLevels.lead", eyebrow: "shareCard.wiki", tone: "recipes", art: "pot" },
  "/gallery/trivia": { title: "galleryRules.trivia.title", summary: "galleryRules.trivia.lead", eyebrow: "shareCard.wiki", tone: "gallery", art: "fish" },
  "/memos": { title: "memosPage.title", summary: "memosPage.lead", eyebrow: "shareCard.wiki", tone: "guides", art: "book" },
  "/beat-boogie": { title: "beatBoogie.title", summary: "beatBoogie.metaDescription", eyebrow: "shareCard.wiki", tone: "guides", art: "trophy" },
  "/privacy": { title: "privacy.title", summary: "privacy.lead", eyebrow: "shareCard.wiki", tone: "home", art: "planet" },
};

export function pageCard(href: string): PageCard | null {
  return TOOL_PAGES[href] ?? SITE_PAGES[href] ?? null;
}

export function systemCard(slug: string): PageCard {
  return {
    title: `systems.items.${slug}.name`,
    summary: `systems.items.${slug}.body`,
    eyebrow: "nav.systems",
    tone: "tools",
    art: "museum",
  };
}

export function directorySegment(href: string): RouteSegment | null {
  const segment = href.slice(1);
  return (ROUTE_SEGMENTS as readonly string[]).includes(segment) ? (segment as RouteSegment) : null;
}

export const SEGMENT_TONE: Record<RouteSegment, CardTone> = {
  neighbors: "neighbors",
  npcs: "neighbors",
  gallery: "gallery",
  furniture: "furniture",
  "furniture-sets": "furniture",
  clothing: "clothing",
  "outfit-sets": "clothing",
  recipes: "recipes",
  starsea: "starsea",
  islets: "starsea",
  "starsea-call": "starsea",
  currencies: "currencies",
  shops: "shops",
  items: "items",
};
