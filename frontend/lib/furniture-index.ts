import { cacheLife, cacheTag } from "next/cache";
import type { Locale } from "@/i18n/locales";
import { listEntitiesFor } from "@/lib/api";
import { BACKEND_TAG, backendGetShared, backendUrl, deferDuringBuild } from "@/lib/backend";
import type { DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { DOUGH, listingsFromTable, sellsForNeighbors, SHOP_TABLE, type ShopListing } from "@/lib/shop-listing";
import { DETAILS_ROW, rowOf } from "@/lib/source-details";
import { firstSource, shortSource, type ShortSource } from "@/lib/source-names";
import type { Clothing, Furniture, Localized, TagId } from "@/types/game-data";

export type WayToGet =
  | { type: "price"; amount: number; currency: string; currencyKey: string; dough: boolean }
  | { type: "craft" }
  | { type: "source"; label: string; labelKey: string; short?: ShortSource };

export interface FurnitureSketch {
  id: string;
  no: number;
  leaf: TagId | null;
  sub: TagId | null;
  size: string;
  colors: TagId[];
  materials: TagId[];
  way: WayToGet | null;
  source: string | null;
  details: string | null;
  set: string | null;
}

export interface SimilarFurniture {
  type: TagId;
  total: number;
  others: FurnitureSketch[];
}

const FEWEST_OTHERS = 3;
const SOURCE_ROWS: ReadonlySet<string> = new Set(["Obtained from", "How to get"]);

type Obtainable = Pick<Furniture, "extra" | "sources" | "recipe"> | Pick<Clothing, "extra" | "sources">;

function sourceLabel(piece: Obtainable): Localized | undefined {
  return piece.sources?.value?.[0]?.label ?? piece.extra?.find((row) => SOURCE_ROWS.has(row.label.eng ?? ""))?.value;
}

const NOT_A_SHARED_SOURCE: ReadonlySet<string> = new Set(["shop", "crafting"]);

function sharedSource(piece: Furniture): string | null {
  const source = piece.sources?.value?.[0];
  if (!source || NOT_A_SHARED_SOURCE.has(source.type)) return null;
  return firstSource(source.label.eng ?? "") || null;
}

export function wayToGet(piece: Obtainable, listings: readonly ShopListing[], locale: Locale): WayToGet | null {
  const regular = listings.find(
    (listing) => !listing.temporary && listing.price > 0 && !sellsForNeighbors(listing.sectionId),
  );
  if (regular) {
    return {
      type: "price",
      amount: regular.price,
      currency: regular.currency,
      currencyKey: regular.currencyKey,
      dough: regular.currencyKey === DOUGH,
    };
  }
  if ("recipe" in piece && piece.recipe) return { type: "craft" };
  const source = sourceLabel(piece);
  const label = firstSource(localize(source, locale));
  const short = shortSource(firstSource(source?.eng ?? ""));
  const labelKey = firstSource(source?.eng ?? "");
  return label ? { type: "source", label, labelKey, ...(short ? { short } : {}) } : null;
}

export function sketchFurniture(
  pieces: readonly Furniture[],
  shops: DataTable | null,
  locale: Locale,
): FurnitureSketch[] {
  const listings = listingsFromTable(shops, locale);
  return pieces.map((piece) => ({
    id: piece.id,
    no: piece.catalogNo,
    leaf: piece.leafType?.value ?? null,
    sub: piece.subType?.value ?? null,
    size: piece.size.value ? `${piece.size.value.w} × ${piece.size.value.h}` : "",
    colors: piece.colors?.value ?? [],
    materials: piece.materials?.value ?? [],
    way: wayToGet(piece, listings.get(piece.id) ?? [], locale),
    source: sharedSource(piece),
    details: rowOf(piece, DETAILS_ROW)?.value.eng ?? null,
    set: piece.setTheme.value,
  }));
}

async function cachedSketches(locale: Locale): Promise<FurnitureSketch[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  const [pieces, shops] = await Promise.all([
    listEntitiesFor("furniture", locale),
    backendGetShared<DataTable>(`/api/datasets/${SHOP_TABLE}?langs=${locale}`),
  ]);
  return sketchFurniture(pieces, shops, locale);
}

export async function furnitureSketches(locale: Locale): Promise<ReadonlyMap<string, FurnitureSketch>> {
  if (!backendUrl()) {
    return new Map(sketchFurniture(await listEntitiesFor("furniture", locale), null, locale).map((each) => [each.id, each]));
  }
  await deferDuringBuild();
  const sketches = await cachedSketches(locale).catch(() => []);
  return new Map(sketches.map((each) => [each.id, each]));
}

function sameTags(a: readonly TagId[], b: readonly TagId[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function sharesTag(a: readonly TagId[], b: readonly TagId[]): boolean {
  return a.some((id) => b.includes(id));
}

export function similarFurniture(
  sketches: ReadonlyMap<string, FurnitureSketch>,
  id: string,
): SimilarFurniture | null {
  const own = sketches.get(id);
  if (!own) return null;
  const poolOf = (type: TagId | null, field: "leaf" | "sub") =>
    type ? [...sketches.values()].filter((each) => each[field] === type) : [];
  const enough = (pool: readonly FurnitureSketch[]) => pool.length > FEWEST_OTHERS;
  const byLeaf = poolOf(own.leaf, "leaf");
  const pool = enough(byLeaf) ? byLeaf : poolOf(own.sub, "sub");
  const type = enough(byLeaf) ? own.leaf : own.sub;
  if (!type || !enough(pool)) return null;
  const distance = (other: FurnitureSketch) => [
    Number(other.size !== own.size),
    Number(!sharesTag(other.materials, own.materials)),
    Number(!sameTags(other.colors, own.colors)),
    Number(!sharesTag(other.colors, own.colors)),
    Math.abs(other.no - own.no),
    other.no,
  ];
  const others = pool
    .filter((each) => each.id !== id)
    .map((sketch) => ({ sketch, ranks: distance(sketch) }))
    .sort((a, b) => {
      const at = a.ranks.findIndex((rank, index) => rank !== b.ranks[index]);
      return at < 0 ? 0 : a.ranks[at] - b.ranks[at];
    })
    .map((each) => each.sketch);
  return { type, total: pool.length, others };
}

export interface SharedSource {
  source: string;
  others: FurnitureSketch[];
  wholeSet: boolean;
}

function membersOf(sketches: ReadonlyMap<string, FurnitureSketch>, source: string): FurnitureSketch[] {
  const labeled = [...sketches.values()].filter((each) => each.source === source);
  const described = labeled.filter((each) => each.details);
  const sharesText = new Set(described.map((each) => each.details)).size < described.length;
  return sharesText ? described : labeled;
}

export function fromSameSource(
  sketches: ReadonlyMap<string, FurnitureSketch>,
  id: string,
  set: readonly string[],
): SharedSource | null {
  const source = sketches.get(id)?.source;
  if (!source) return null;
  const members = membersOf(sketches, source);
  if (!members.some((each) => each.id === id)) return null;
  const others = members.filter((each) => each.id !== id && !set.includes(each.id));
  const wholeSet = set.length > 1 && others.length === 0 && set.every((piece) => sketches.get(piece)?.source === source);
  return { source, others: others.sort((a, b) => a.no - b.no), wholeSet };
}

export interface SetCost {
  count: number;
  prices: { amount: number; currency: string }[];
  sold: number;
  crafted: number;
  other: number;
  sources: string[];
}

export function setCost(ways: readonly (WayToGet | null | undefined)[]): SetCost {
  const prices = new Map<string, number>();
  const cost: SetCost = { count: ways.length, prices: [], sold: 0, crafted: 0, other: 0, sources: [] };
  for (const way of ways) {
    if (way?.type === "price") {
      prices.set(way.currency, (prices.get(way.currency) ?? 0) + way.amount);
      cost.sold += 1;
    } else if (way?.type === "craft") cost.crafted += 1;
    else {
      cost.other += 1;
      const source = way?.label ?? "";
      if (!cost.sources.includes(source)) cost.sources.push(source);
    }
  }
  return { ...cost, prices: [...prices].map(([currency, amount]) => ({ currency, amount })) };
}
