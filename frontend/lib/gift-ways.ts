import { sellsForNeighbors, type ShopListing } from "@/lib/shop-listing";
import type { Entity, Localized, Recipe, RecipeMaterial } from "@/types/game-data";

const INGREDIENTS_ROW = "Ingredients";

export type GiftWay =
  | { type: "shop"; listing: ShopListing }
  | { type: "cook"; ingredients: Localized }
  | { type: "craft"; materials: readonly RecipeMaterial[] };

export function giftWay(
  gift: Entity,
  listings: readonly ShopListing[],
  recipe: Recipe | null,
): GiftWay | null {
  const regular = listings.filter((listing) => !listing.temporary && listing.price > 0);
  const listing = regular.find((each) => !sellsForNeighbors(each.sectionId)) ?? regular[0];
  if (listing) return { type: "shop", listing };
  const ingredients = gift.kind === "recipe" ? gift.extra?.find((row) => row.label.eng === INGREDIENTS_ROW)?.value : undefined;
  if (ingredients) return { type: "cook", ingredients };
  if (recipe && recipe.materials.length > 0) return { type: "craft", materials: recipe.materials };
  return null;
}
