import type { EntityKind } from "@/types/game-data";

export const ROUTE_SEGMENTS = [
  "neighbors",
  "gallery",
  "furniture",
  "clothing",
  "recipes",
  "starsea",
  "currencies",
] as const;
export type RouteSegment = (typeof ROUTE_SEGMENTS)[number];

export type PageKind = EntityKind | "guide";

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
};

export const SEGMENT_KINDS: Record<RouteSegment, EntityKind[]> = {
  neighbors: ["neighbor"],
  gallery: ["critter", "crop", "forage"],
  furniture: ["furniture"],
  clothing: ["clothing"],
  recipes: ["recipe"],
  starsea: ["planetoid"],
  currencies: ["currency"],
};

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
};

export function kindHref(kind: EntityKind): string {
  return `/${KIND_SEGMENT[kind]}`;
}

export function entityHref(entity: { kind: PageKind; slug: string }): string {
  if (entity.kind === "guide") return `/guides/${entity.slug}`;
  return `/${KIND_SEGMENT[entity.kind]}/${entity.slug}`;
}

export const SECTION_LETTER: Record<RouteSegment, string> = {
  neighbors: "N",
  gallery: "G",
  furniture: "F",
  clothing: "C",
  recipes: "R",
  starsea: "S",
  currencies: "M",
};

export function catalogLabel(catalogNo: number): string {
  return String(catalogNo).padStart(3, "0");
}

export function catalogCode(entity: { kind: EntityKind; catalogNo: number }): string {
  return `${SECTION_LETTER[KIND_SEGMENT[entity.kind]]}-${catalogLabel(entity.catalogNo)}`;
}

export const NAV_SECTIONS = [
  { key: "neighbors", href: "/neighbors" },
  { key: "gallery", href: "/gallery" },
  { key: "furniture", href: "/furniture" },
  { key: "clothing", href: "/clothing" },
  { key: "recipes", href: "/recipes" },
  { key: "starsea", href: "/starsea" },
  { key: "currencies", href: "/currencies" },
  { key: "calendar", href: "/calendar" },
  { key: "news", href: "/news" },
  { key: "data", href: "/data" },
  { key: "guides", href: "/guides" },
  { key: "tools", href: "/tools" },
  { key: "changelog", href: "/changelog" },
] as const;
export type NavKey = (typeof NAV_SECTIONS)[number]["key"];
