import { COMMUNITY_ROOT, communityPageHref } from "@/lib/community";
import { inspoCardPath, type HasFurniture } from "@/lib/inspo";
import { REDEEM_GUIDE_SLUG } from "@/lib/redeem-codes";
import { SITE_URL } from "@/lib/site";
import type { EntityKind } from "@/types/game-data";

export const CHEF_LEVELS_PATH = "/recipes/by-chef-level";
export const TRIVIA_HREF = "/gallery/trivia";
export const SECTION_PAGES: ReadonlySet<string> = new Set([CHEF_LEVELS_PATH, TRIVIA_HREF]);

export const ROUTE_SEGMENTS = [
  "neighbors",
  "npcs",
  "gallery",
  "furniture",
  "clothing",
  "recipes",
  "starsea",
  "currencies",
  "shops",
  "starsea-call",
  "furniture-sets",
  "outfit-sets",
  "items",
  "islets",
] as const;
export type RouteSegment = (typeof ROUTE_SEGMENTS)[number];

export type PageKind = EntityKind | "guide" | "page";

export interface PageLink {
  kind: PageKind;
  slug: string;
  sectionSlug?: string;
}

export const KIND_SEGMENT: Record<EntityKind, RouteSegment> = {
  neighbor: "neighbors",
  critter: "gallery",
  crop: "gallery",
  forage: "gallery",
  furniture: "furniture",
  clothing: "clothing",
  recipe: "recipes",
  planetoid: "starsea",
  currency: "currencies",
  shop: "shops",
  banner: "starsea-call",
  "furniture-set": "furniture-sets",
  "outfit-set": "outfit-sets",
  item: "items",
  islet: "islets",
};

export const SEGMENT_KINDS: Record<RouteSegment, EntityKind[]> = {
  neighbors: ["neighbor"],
  npcs: ["neighbor"],
  gallery: ["critter", "crop", "forage"],
  furniture: ["furniture"],
  clothing: ["clothing"],
  recipes: ["recipe"],
  starsea: ["planetoid"],
  currencies: ["currency"],
  shops: ["shop"],
  "starsea-call": ["banner"],
  "furniture-sets": ["furniture-set"],
  "outfit-sets": ["outfit-set"],
  items: ["item"],
  islets: ["islet"],
};

export const BROWSE_KINDS: Record<RouteSegment, EntityKind[]> = {
  ...SEGMENT_KINDS,
  gallery: [...SEGMENT_KINDS.gallery, "recipe"],
};

export function isDish(recipe: { id: string }): boolean {
  return /^recipe\.20\d{5}$/.test(recipe.id);
}

export function listedIn(
  segment: RouteSegment,
  entity: { kind: string; id: string; role?: string },
): boolean {
  if (!inSegment(segment, entity)) return false;
  if (segment !== "gallery") return true;
  return entity.kind === "recipe" ? isDish(entity) : true;
}

export const KIND_LABEL: Record<EntityKind, string> = {
  neighbor: "Neighbor",
  critter: "Creature",
  crop: "Crop",
  forage: "Forage",
  furniture: "Furniture",
  clothing: "Clothing",
  recipe: "Recipe",
  planetoid: "Planetoid",
  currency: "Currency",
  shop: "Shop",
  banner: "Starsea Call pool",
  "furniture-set": "Furniture set",
  "outfit-set": "Outfit set",
  item: "Item",
  islet: "Islet",
};

export const KIND_LABEL_PLURAL: Record<EntityKind, string> = {
  neighbor: "Neighbors",
  critter: "Creatures",
  crop: "Crops",
  forage: "Forage",
  furniture: "Furniture",
  clothing: "Clothing",
  recipe: "Recipes",
  planetoid: "Planetoids",
  currency: "Currencies",
  shop: "Shops",
  banner: "Starsea Call pools",
  "furniture-set": "Furniture sets",
  "outfit-set": "Outfit sets",
  item: "Items",
  islet: "Islets",
};

export const UNCOLLECTED_SEGMENTS: readonly RouteSegment[] = [
  "currencies",
  "shops",
  "starsea-call",
  "furniture-sets",
  "outfit-sets",
  "items",
  "islets",
];
export const UNCOLLECTED_KINDS: readonly EntityKind[] = UNCOLLECTED_SEGMENTS.flatMap(
  (segment) => SEGMENT_KINDS[segment],
);
export const UNFOUND_SEGMENTS: readonly RouteSegment[] = [...UNCOLLECTED_SEGMENTS, "npcs"];
export const UNTRACKED_SEGMENTS: readonly RouteSegment[] = ["starsea", "npcs", ...UNCOLLECTED_SEGMENTS];

export function entitySegment(entity: { kind: EntityKind; role?: string }): RouteSegment {
  return entity.kind === "neighbor" && entity.role === "npc" ? "npcs" : KIND_SEGMENT[entity.kind];
}

export function inSegment(segment: RouteSegment, entity: { kind: string; role?: string }): boolean {
  if (entity.kind !== "neighbor") return true;
  if (segment === "npcs") return entity.role === "npc";
  if (segment === "neighbors") return entity.role !== "npc";
  return true;
}

export function sectionTitleKey(segment: RouteSegment): `nav.${RouteSegment}` {
  return `nav.${segment}`;
}

export function kindHref(kind: EntityKind): string {
  return `/${KIND_SEGMENT[kind]}`;
}

export function entityPath(entity: PageLink): string {
  if (entity.kind === "guide") return entity.slug === REDEEM_GUIDE_SLUG ? "/redeemable-codes" : `/guides/${entity.slug}`;
  if (entity.kind === "page") {
    return entity.sectionSlug ? communityPageHref(entity.sectionSlug, entity.slug) : COMMUNITY_ROOT;
  }
  return `/${KIND_SEGMENT[entity.kind]}/${entity.slug}`;
}

export function entityHref(entity: PageLink, hasFurniture?: HasFurniture): string {
  return (entity.kind === "recipe" && inspoCardPath(entity.slug, hasFurniture)) || entityPath(entity);
}

export const SECTION_LETTER: Record<RouteSegment, string> = {
  neighbors: "N",
  npcs: "P",
  gallery: "G",
  furniture: "F",
  clothing: "C",
  recipes: "R",
  starsea: "S",
  currencies: "M",
  shops: "H",
  "starsea-call": "B",
  "furniture-sets": "FS",
  "outfit-sets": "OS",
  items: "I",
  islets: "IS",
};

export function ownSitePath(href: string | undefined): string | null {
  if (!href?.startsWith(`${SITE_URL}/`)) return null;
  return href.slice(SITE_URL.length);
}

export function catalogLabel(catalogNo: number): string {
  return String(catalogNo).padStart(3, "0");
}

export function catalogCode(entity: { kind: EntityKind; catalogNo: number }): string {
  return `${SECTION_LETTER[KIND_SEGMENT[entity.kind]]}-${catalogLabel(entity.catalogNo)}`;
}

export const NAV_SECTIONS = [
  { key: "neighbors", href: "/neighbors" },
  { key: "npcs", href: "/npcs" },
  { key: "memos", href: "/memos" },
  { key: "gallery", href: "/gallery" },
  { key: "furniture", href: "/furniture" },
  { key: "furniture-sets", href: "/furniture-sets" },
  { key: "vignettes", href: "/vignettes" },
  { key: "clothing", href: "/clothing" },
  { key: "outfit-sets", href: "/outfit-sets" },
  { key: "recipes", href: "/recipes" },
  { key: "items", href: "/items" },
  { key: "starsea", href: "/starsea" },
  { key: "islets", href: "/islets" },
  { key: "starsea-call", href: "/starsea-call" },
  { key: "shops", href: "/shops" },
  { key: "market", href: "/market" },
  { key: "currencies", href: "/currencies" },
  { key: "beat-boogie", href: "/beat-boogie" },
  { key: "calendar", href: "/calendar" },
  { key: "news", href: "/news" },
  { key: "systems", href: "/systems" },
  { key: "images", href: "/images" },
  { key: "guides", href: "/guides" },
  { key: "tools", href: "/tools" },
  { key: "changelog", href: "/changelog" },
] as const;
export type NavKey = (typeof NAV_SECTIONS)[number]["key"];
