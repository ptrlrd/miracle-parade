import type { Locale } from "@/i18n/locales";
import { wayToGet, type WayToGet } from "@/lib/furniture-index";
import { localize } from "@/lib/localize";
import { countedIn, DOUGH, sellsForNeighbors, type ShopListing } from "@/lib/shop-listing";
import { firstSource, shortSource } from "@/lib/source-names";
import type { Entity, Furniture, Localized, Recipe, RecipeMaterial, SourceLine } from "@/types/game-data";

const SOURCE_ROWS: ReadonlySet<string> = new Set(["Obtained from", "How to get"]);
const CRAFTING = "crafting";

type PricedSource = SourceLine & { price: number; currency: Localized };

function pricedSource(piece: Furniture): PricedSource | undefined {
  return piece.sources?.value?.find((line): line is PricedSource => Boolean(line.price && line.currency));
}

export function pieceWay(piece: Furniture, listings: readonly ShopListing[], locale: Locale): WayToGet | null {
  const way = wayToGet(piece, listings, locale);
  if (way?.type === "price") return way;
  const priced = pricedSource(piece);
  if (!priced) return way;
  return {
    type: "price",
    amount: priced.price,
    currency: countedIn(priced.currency, locale),
    currencyKey: priced.currency.eng ?? "",
    dough: priced.currency.eng === DOUGH,
  };
}

export function sourceLabels(piece: Pick<Furniture, "sources">): Localized[] {
  const labels = (piece.sources?.value ?? []).filter((line) => line.type !== CRAFTING && !line.price).map((line) => line.label);
  return labels.filter((label, at) => labels.findIndex((each) => each.eng === label.eng) === at);
}

export function allSources(labels: readonly Localized[], locale: Locale): string {
  return labels.map((label) => firstSource(localize(label, locale))).join("; ");
}

export function pieceSource(
  piece: Furniture,
  listings: readonly ShopListing[],
  locale: Locale,
  neighbors: readonly Pick<Entity, "name">[],
): string {
  const regular = listings.find((listing) => !listing.temporary && !sellsForNeighbors(listing.sectionId));
  if (regular) return regular.shop;
  const several = sourceLabels(piece);
  if (several.length > 1) return allSources(several, locale);
  const lines = piece.sources?.value ?? [];
  const label =
    lines.find((line) => line.type !== CRAFTING)?.label ??
    piece.extra?.find((row) => SOURCE_ROWS.has(row.label.eng ?? ""))?.value ??
    lines[0]?.label;
  const english = firstSource(label?.eng ?? "");
  const giver = shortSource(english);
  if (giver && "neighbor" in giver && !neighbors.some((each) => each.name.eng === giver.neighbor)) return "";
  return firstSource(localize(label, locale));
}

export interface MaterialLine {
  id: string;
  name: Localized;
  qty: number;
}

export function materialLines(materials: readonly RecipeMaterial[], known: ReadonlyMap<string, Entity>): MaterialLine[] {
  return materials.flatMap(({ item, qty }) => {
    const page = known.get(item.id);
    return page ? [{ id: page.id, name: page.name, qty }] : [];
  });
}

export function sumMaterials(lists: readonly (readonly MaterialLine[])[]): MaterialLine[] {
  const total = new Map<string, MaterialLine>();
  for (const line of lists.flat()) total.set(line.id, { ...line, qty: line.qty + (total.get(line.id)?.qty ?? 0) });
  return [...total.values()].sort((a, b) => b.qty - a.qty);
}

export function recipeOf(piece: Furniture, recipes: ReadonlyMap<string, Entity>): Recipe | null {
  const recipe = piece.recipe ? recipes.get(piece.recipe.id) : undefined;
  return recipe?.kind === "recipe" ? recipe : null;
}
