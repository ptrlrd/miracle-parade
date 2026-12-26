import { cacheLife, cacheTag } from "next/cache";
import type { Locale } from "@/i18n/locales";
import { listEntitiesFor } from "@/lib/api";
import { BACKEND_TAG, backendGetShared, backendUrl, deferDuringBuild } from "@/lib/backend";
import type { DataTable } from "@/lib/data-tables";
import { wayToGet, type WayToGet } from "@/lib/furniture-index";
import { listingsFromTable, SHOP_TABLE } from "@/lib/shop-listing";
import type { Clothing, ClothingCategory, TagId } from "@/types/game-data";

export interface ClothingSketch {
  id: string;
  no: number;
  category: ClothingCategory;
  type: TagId | null;
  colors: TagId[];
  materials: TagId[];
  styles: TagId[];
  way: WayToGet | null;
}

const OUTFIT_SLOTS: readonly ClothingCategory[] = [
  "dress",
  "top",
  "bottom",
  "shoes",
  "socks",
  "hat",
  "accessory",
  "bag",
];
const SAME_BODY: Partial<Record<ClothingCategory, readonly ClothingCategory[]>> = {
  dress: ["top", "bottom"],
  top: ["dress"],
  bottom: ["dress"],
};
const FEWEST_MATCHES = 2;
export const LOOK_CATEGORIES: ReadonlySet<ClothingCategory> = new Set(["hair", "face"]);

export function sketchClothing(pieces: readonly Clothing[], shops: DataTable | null, locale: Locale): ClothingSketch[] {
  const listings = listingsFromTable(shops, locale);
  return pieces.map((piece) => ({
    id: piece.id,
    no: piece.catalogNo,
    category: piece.category,
    type: piece.subType?.value ?? null,
    colors: piece.colors?.value ?? [],
    materials: piece.materials?.value ?? [],
    styles: piece.styles?.value ?? [],
    way: wayToGet(piece, listings.get(piece.id) ?? [], locale),
  }));
}

async function cachedSketches(locale: Locale): Promise<ClothingSketch[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  const [pieces, shops] = await Promise.all([
    listEntitiesFor("clothing", locale),
    backendGetShared<DataTable>(`/api/datasets/${SHOP_TABLE}?langs=${locale}`),
  ]);
  return sketchClothing(pieces, shops, locale);
}

export async function clothingSketches(locale: Locale): Promise<ClothingSketch[]> {
  if (!backendUrl()) return sketchClothing(await listEntitiesFor("clothing", locale), null, locale);
  await deferDuringBuild();
  return cachedSketches(locale).catch(() => []);
}

const shared = (a: readonly TagId[], b: readonly TagId[]) => a.filter((id) => b.includes(id)).length;

export function goesWith(sketches: readonly ClothingSketch[], id: string): ClothingSketch[] {
  const own = sketches.find((each) => each.id === id);
  if (!own || !OUTFIT_SLOTS.includes(own.category)) return [];
  const taken = new Set<ClothingCategory>([own.category, ...(SAME_BODY[own.category] ?? [])]);
  const picks: ClothingSketch[] = [];
  const best = OUTFIT_SLOTS.map((slot) => {
    const matches = sketches
      .filter((each) => each.category === slot && shared(each.colors, own.colors) > 0 && shared(each.styles, own.styles) > 0)
      .map((each) => ({
        each,
        traits: shared(each.colors, own.colors) + shared(each.styles, own.styles) + shared(each.materials, own.materials),
      }))
      .sort((a, b) => b.traits - a.traits || a.each.no - b.each.no);
    return { slot, match: matches[0] };
  });
  const body = best.filter(({ slot, match }) => match && !taken.has(slot) && slot in SAME_BODY);
  const dress = body.find(({ slot }) => slot === "dress");
  const separates = body.filter(({ slot }) => slot !== "dress");
  const wearsDress =
    dress !== undefined && dress.match.traits > Math.max(0, ...separates.map(({ match }) => match.traits));
  if (wearsDress) for (const slot of SAME_BODY.dress ?? []) taken.add(slot);
  else if (separates.length > 0) taken.add("dress");
  for (const { slot, match } of best) if (match && !taken.has(slot)) picks.push(match.each);
  return picks.length >= FEWEST_MATCHES ? picks : [];
}

export function sameType(sketches: readonly ClothingSketch[], id: string): { type: TagId; others: ClothingSketch[] } | null {
  const own = sketches.find((each) => each.id === id);
  if (!own?.type || !LOOK_CATEGORIES.has(own.category)) return null;
  const others = sketches.filter((each) => each.id !== id && each.type === own.type).sort((a, b) => a.no - b.no);
  return others.length > 0 ? { type: own.type, others } : null;
}
