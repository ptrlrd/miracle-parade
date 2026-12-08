import {
  NAV_SECTIONS,
  ROUTE_SEGMENTS,
  SECTION_TAB_GROUPS,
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
export const COMMUNITY_NAV: NavItem[] = NAV_SECTIONS.filter((s) => !isSection(s.key));
export const NAV_ITEMS: NavItem[] = [HOME, ...DATABASE_NAV, ...COMMUNITY_NAV];

const ALSO_UNDER: Record<string, readonly string[]> = Object.fromEntries(
  SECTION_TAB_GROUPS.map((group) => [`/${group[0]}`, group.map((segment) => `/${segment}`)]),
);

export function isActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return (ALSO_UNDER[href] ?? [href]).some(
    (under) => pathname === under || pathname.startsWith(`${under}/`),
  );
}

export const NAV_TILE: Record<NavItemKey, string> = {
  home: "bg-tile-yellow",
  neighbors: "bg-tile-pink",
  gallery: "bg-tile-blue",
  furniture: "bg-tile-plum",
  clothing: "bg-tile-blue",
  recipes: "bg-tile-coral",
  items: "bg-tile-yellow",
  starsea: "bg-tile-green",
  shops: "bg-tile-pink",
  calendar: "bg-tile-pink",
  news: "bg-tile-coral",
  systems: "bg-tile-plum",
  data: "bg-tile-green",
  guides: "bg-tile-blue",
  tools: "bg-tile-yellow",
  changelog: "bg-tile-green",
};
