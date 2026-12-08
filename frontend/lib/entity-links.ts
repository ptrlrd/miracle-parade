import type { EntityKind } from "@/types/game-data";

export const ROUTE_SEGMENTS = [
  "neighbors",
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
  shop: "shops",
  banner: "starsea-call",
  "furniture-set": "furniture-sets",
  "outfit-set": "outfit-sets",
  item: "items",
  islet: "islets",
};

export const SEGMENT_KINDS: Record<RouteSegment, EntityKind[]> = {
  neighbors: ["neighbor"],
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
export const UNTRACKED_SEGMENTS: readonly RouteSegment[] = ["starsea", ...UNCOLLECTED_SEGMENTS];

export const SECTION_TAB_GROUPS = [
  ["shops", "currencies"],
  ["starsea", "islets", "starsea-call"],
  ["furniture", "furniture-sets"],
  ["clothing", "outfit-sets"],
] as const satisfies readonly (readonly RouteSegment[])[];
export type SectionTabGroup = (typeof SECTION_TAB_GROUPS)[number];

export const TILE_COUNTS_EVERY_TAB: readonly RouteSegment[] = ["shops", "starsea"];

export function sectionTabs(segment: RouteSegment): SectionTabGroup | undefined {
  return SECTION_TAB_GROUPS.find((group) => (group as readonly RouteSegment[]).includes(segment));
}

export function tileSegments(segment: RouteSegment): readonly RouteSegment[] {
  return (TILE_COUNTS_EVERY_TAB.includes(segment) && sectionTabs(segment)) || [segment];
}

type SetSegment = "furniture-sets" | "outfit-sets";

export function sectionTitleKey(
  segment: RouteSegment,
):
  | `nav.${Exclude<RouteSegment, "shops" | "starsea-call" | "islets" | SetSegment>}`
  | "kindsPlural.shop"
  | "kindsPlural.furniture-set"
  | "kindsPlural.outfit-set"
  | "kindsPlural.islet"
  | "browse.sectionTabs.starsea-call" {
  if (segment === "shops") return "kindsPlural.shop";
  if (segment === "starsea-call") return "browse.sectionTabs.starsea-call";
  if (segment === "furniture-sets") return "kindsPlural.furniture-set";
  if (segment === "outfit-sets") return "kindsPlural.outfit-set";
  if (segment === "islets") return "kindsPlural.islet";
  return `nav.${segment}`;
}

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
  shops: "H",
  "starsea-call": "B",
  "furniture-sets": "FS",
  "outfit-sets": "OS",
  items: "I",
  islets: "IS",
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
  { key: "items", href: "/items" },
  { key: "starsea", href: "/starsea" },
  { key: "shops", href: "/shops" },
  { key: "calendar", href: "/calendar" },
  { key: "news", href: "/news" },
  { key: "systems", href: "/systems" },
  { key: "data", href: "/data" },
  { key: "guides", href: "/guides" },
  { key: "tools", href: "/tools" },
  { key: "changelog", href: "/changelog" },
] as const;
export type NavKey = (typeof NAV_SECTIONS)[number]["key"];
