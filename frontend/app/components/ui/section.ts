import type { RouteSegment } from "@/lib/entity-links";

export const SECTION_CLASS: Record<RouteSegment, string> = {
  neighbors: "section-neighbors",
  npcs: "section-neighbors",
  omnidex: "section-gallery",
  furniture: "section-furniture",
  clothing: "section-clothing",
  recipes: "section-recipes",
  starsea: "section-starsea",
  currencies: "section-currencies",
  shops: "section-shops",
  "starsea-call": "section-starsea-call",
  "furniture-sets": "section-furniture-sets",
  "outfit-sets": "section-outfit-sets",
  items: "section-items",
  islets: "section-islets",
};

export type LeafTone = RouteSegment | "gallery" | "action";

export const TONE_CLASS: Record<LeafTone, string> = {
  ...SECTION_CLASS,
  gallery: "section-gallery",
  action: "section-action",
};
