import { TRIVIA_HREF, CHEF_LEVELS_PATH, ROUTE_SEGMENTS } from "@/lib/entity-links";
import { BLUEPRINTS_PATH, OUTFITS_PATH } from "@/lib/blueprints";
import { COMMUNITY_ROOT } from "@/lib/community";
import { ASSETS_URL } from "@/lib/site";

export const CARD_ART_VERSION = "1";
export const CARD_ART_URL = `${ASSETS_URL}/og/${CARD_ART_VERSION}`;

const SCENE = { layout: "scene", markSide: "right" } as const;
const SIDE = { layout: "side", markSide: "right" } as const;

export const PAGE_ART = {
  home: { layout: "home", markSide: "right" },
  recipes: SIDE,
  furniture: SCENE,
  "furniture-sets": SCENE,
  clothing: SIDE,
  "outfit-sets": SIDE,
  outfits: SIDE,
  neighbors: SCENE,
  npcs: SCENE,
  friends: SCENE,
  islets: SCENE,
  voyage: SCENE,
  omnidex: SIDE,
  fishing: SIDE,
  flowers: SIDE,
  farming: SCENE,
  currencies: SIDE,
  items: SIDE,
  gifts: SIDE,
  shops: SIDE,
  starsea: SCENE,
  "starsea-call": { layout: "scene", markSide: "left" },
  calendar: SCENE,
  vignettes: SCENE,
  music: SCENE,
  guides: SCENE,
  tools: SCENE,
  news: SIDE,
  "news-item": SIDE,
  market: SIDE,
  "outfit-studio": SIDE,
  passport: { layout: "scene", markSide: "none" },
  "discord-bot": SIDE,
  minicorner: SCENE,
  codes: SCENE,
  about: SCENE,
} as const satisfies Record<string, { layout: "home" | "side" | "scene"; markSide: "left" | "right" | "none" }>;

export type PageArtName = keyof typeof PAGE_ART;

export function pageArtUrl(name: PageArtName): string {
  return `${CARD_ART_URL}/pages/${name}.jpg`;
}

const PAGES: Record<string, PageArtName> = {
  "/": "home",
  "/recipes": "recipes",
  [CHEF_LEVELS_PATH]: "recipes",
  "/furniture": "furniture",
  "/furniture-sets": "furniture-sets",
  "/clothing": "clothing",
  "/outfit-sets": "outfit-sets",
  "/neighbors": "neighbors",
  "/npcs": "npcs",
  "/islets": "islets",
  "/gallery": "omnidex",
  [TRIVIA_HREF]: "omnidex",
  "/currencies": "currencies",
  "/items": "items",
  "/shops": "shops",
  "/starsea": "starsea",
  "/starsea-call": "starsea-call",
  "/guides": "guides",
  [COMMUNITY_ROOT]: "guides",
  "/tools": "tools",
  "/systems": "tools",
  "/achievements": "tools",
  "/account": "tools",
  "/developers": "tools",
  "/developers/icons": "tools",
  "/news": "news",
  "/changelog": "about",
  "/about": "about",
  "/images": "about",
  "/privacy": "about",
  "/memos": "guides",
  "/market": "market",
  "/calendar": "calendar",
  "/dailies": "farming",
  "/greennote": "farming",
  "/vignettes": "vignettes",
  "/beat-boogie": "music",
  "/redeemable-codes": "codes",
  [BLUEPRINTS_PATH]: "minicorner",
  [OUTFITS_PATH]: "outfits",
  "/minicorner/questions": "friends",
  "/tools/catch-now": "fishing",
  "/tools/catch-records": "fishing",
  "/tools/item-finder": "items",
  "/tools/crafting-calculator": "items",
  "/tools/flower-breeding": "flowers",
  "/tools/gifts": "gifts",
  "/tools/friend-board": "friends",
  "/tools/code-board": "codes",
  "/tools/passport": "passport",
  "/tools/discord-bot": "discord-bot",
  "/tools/starsea-voyage": "voyage",
  "/tools/neighbor-planner": "neighbors",
  "/tools/luca-arbor-planner": "guides",
  "/tools/outfit-studio": "outfit-studio",
  "/tools/house-planner": "furniture",
};

export const ART_PAGES = Object.keys(PAGES);

export function pageArtFor(href: string): PageArtName | null {
  return Object.hasOwn(PAGES, href) ? PAGES[href] : null;
}

const GUIDE_ART: Record<string, PageArtName> = {
  "beat-boogie": "music",
  "best-food-for-strength": "recipes",
  "best-friends": "friends",
  "currencies-for-hoyoverse-players": "currencies",
  "daily-reset-time": "farming",
  "every-currency": "currencies",
  farming: "farming",
  "first-week-walkthrough": "neighbors",
  "how-to-grow-dreamcrown-crops": "farming",
  "life-guide": "guides",
  lucasprouts: "guides",
  "miracle-parade-broadcast-studio": "news",
  "neighbor-hangouts": "neighbors",
  "quality-tiers": "items",
  "season-of-snowfall": "islets",
  "starsea-call": "starsea-call",
  "steam-deck": "tools",
  "trading-and-gifting": "gifts",
  vignettes: "vignettes",
};

export function guideArtFor(slug: string): PageArtName | null {
  return Object.hasOwn(GUIDE_ART, slug) ? GUIDE_ART[slug] : null;
}

const PAGE_NUMBER = /^\/([a-z-]+)\/page\/\d+$/;
const SHARED_WORK = /^\/minicorner\/(?:(?:collections|creators|questions)\/)?[^/]+$/;

export function cardPageFor(href: string): string {
  const numbered = PAGE_NUMBER.exec(href);
  if (numbered && (ROUTE_SEGMENTS as readonly string[]).includes(numbered[1])) return `/${numbered[1]}`;
  if (pageArtFor(href)) return href;
  return SHARED_WORK.test(href) ? BLUEPRINTS_PATH : href;
}
