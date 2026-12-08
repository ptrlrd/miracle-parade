import { SEGMENT_KINDS } from "@/lib/entity-links";
import type { Entity, EntityByKind, EntityKind } from "@/types/game-data";
import { banners } from "./banners";
import { clothing } from "./clothing";
import { currencies } from "./currencies";
import { critters } from "./critters";
import { crops } from "./crops";
import { forage } from "./forage";
import { furniture } from "./furniture";
import { islets } from "./islets";
import { items } from "./items";
import { neighbors } from "./neighbors";
import { planetoids } from "./planetoids";
import { recipes } from "./recipes";
import { furnitureSets, outfitSets } from "./sets";
import { shops } from "./shops";

export { updates } from "./updates";

export const FIXTURES: { [K in EntityKind]: EntityByKind[K][] } = {
  neighbor: neighbors,
  critter: critters,
  crop: crops,
  forage,
  furniture,
  clothing,
  recipe: recipes,
  planetoid: planetoids,
  currency: currencies,
  shop: shops,
  banner: banners,
  "furniture-set": furnitureSets,
  "outfit-set": outfitSets,
  item: items,
  islet: islets,
};

for (const kinds of Object.values(SEGMENT_KINDS)) {
  let next = 1;
  for (const kind of kinds) {
    for (const entity of FIXTURES[kind] as Entity[]) entity.catalogNo = next++;
  }
}

export const ALL_ENTITIES: Entity[] = Object.values(FIXTURES).flat();
