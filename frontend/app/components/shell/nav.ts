import {
  NAV_SECTIONS,
  ROUTE_SEGMENTS,
  type NavKey,
  type RouteSegment,
} from "@/lib/entity-links";

export type NavItemKey = "home" | NavKey;
export interface NavItem {
  key: NavItemKey;
  href: string;
}

const HOME: NavItem = { key: "home", href: "/" };

export function isSection(key: string): key is RouteSegment {
  return (ROUTE_SEGMENTS as readonly string[]).includes(key);
}

export const DATABASE_NAV = NAV_SECTIONS.filter(
  (s): s is Extract<(typeof NAV_SECTIONS)[number], { key: RouteSegment }> => isSection(s.key),
);
const SUB_SECTIONS: readonly NavKey[] = ["npcs"];
export const COMMUNITY_NAV: NavItem[] = NAV_SECTIONS.filter(
  (s) => !isSection(s.key) && !SUB_SECTIONS.includes(s.key),
);
const SUB_NAV: NavItem[] = NAV_SECTIONS.filter((s) => SUB_SECTIONS.includes(s.key));
export const NAV_ITEMS: NavItem[] = [HOME, ...DATABASE_NAV, ...SUB_NAV, ...COMMUNITY_NAV];

export const NAV_GROUPS = [
  { key: "collect", items: ["neighbors", "npcs", "gallery", "recipes", "items"] },
  { key: "style", items: ["furniture", "furniture-sets", "clothing", "outfit-sets"] },
  { key: "explore", items: ["starsea", "islets", "starsea-call", "shops", "market", "currencies"] },
  { key: "learn", items: ["systems", "guides", "data", "images", "tools"] },
  { key: "updates", items: ["calendar", "news", "changelog"] },
] as const satisfies readonly { key: string; items: readonly NavKey[] }[];

export const NEW_SECTIONS: readonly NavItemKey[] = ["market"];

export function isNew(key: NavItemKey): boolean {
  return NEW_SECTIONS.includes(key);
}

export function isActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export const NAV_TILE: Record<NavItemKey, string> = {
  home: "bg-tile-yellow",
  neighbors: "bg-tile-pink",
  npcs: "bg-tile-yellow",
  gallery: "bg-tile-blue",
  furniture: "bg-tile-plum",
  "furniture-sets": "bg-tile-coral",
  clothing: "bg-tile-blue",
  "outfit-sets": "bg-tile-green",
  recipes: "bg-tile-coral",
  items: "bg-tile-yellow",
  starsea: "bg-tile-green",
  islets: "bg-tile-blue",
  "starsea-call": "bg-tile-plum",
  shops: "bg-tile-pink",
  market: "bg-tile-green",
  currencies: "bg-tile-yellow",
  calendar: "bg-tile-pink",
  news: "bg-tile-coral",
  systems: "bg-tile-plum",
  data: "bg-tile-green",
  images: "bg-tile-pink",
  guides: "bg-tile-blue",
  tools: "bg-tile-yellow",
  changelog: "bg-tile-green",
};
