import type { Locale } from "@/i18n/locales";
import { wayToGet, type WayToGet } from "@/lib/furniture-index";
import type { ShopListing } from "@/lib/shop-listing";
import type { Entity } from "@/types/game-data";

export type PieceWay =
  | { type: "dough"; each: number }
  | { type: "craft" }
  | { type: "source"; label: string; labelKey: string; short?: Extract<WayToGet, { type: "source" }>["short"] };

export interface VignetteCost {
  dough: number;
  sold: number;
  crafted: number;
  other: number;
}

export function pieceWay(entity: Entity, listings: readonly ShopListing[], locale: Locale): PieceWay | null {
  const way = wayToGet(entity as Parameters<typeof wayToGet>[0], listings, locale);
  if (way?.type === "price" && way.dough) return { type: "dough", each: way.amount };
  if ("recipe" in entity && entity.recipe) return { type: "craft" };
  if (way?.type === "price") {
    const listing = listings.find((each) => each.price === way.amount && each.currencyKey === way.currencyKey);
    return listing ? { type: "source", label: listing.shop, labelKey: listing.shop } : null;
  }
  return way;
}

export function vignetteCost(items: readonly { qty?: number; way?: PieceWay }[]): VignetteCost | null {
  if (items.length === 0) return null;
  const cost: VignetteCost = { dough: 0, sold: 0, crafted: 0, other: 0 };
  for (const { qty = 1, way } of items) {
    if (way?.type === "dough") {
      cost.dough += way.each * qty;
      cost.sold += qty;
    } else if (way?.type === "craft") cost.crafted += qty;
    else cost.other += qty;
  }
  return cost;
}

export type CostKey =
  | "costSold"
  | "costSoldCraft"
  | "costAllCrafted"
  | "costOther"
  | "costSoldOther"
  | "costCraftOther"
  | "costMixed";

export function costKey({ sold, crafted, other }: VignetteCost): CostKey {
  if (sold > 0) {
    if (crafted > 0) return other > 0 ? "costMixed" : "costSoldCraft";
    return other > 0 ? "costSoldOther" : "costSold";
  }
  if (crafted > 0) return other > 0 ? "costCraftOther" : "costAllCrafted";
  return "costOther";
}
