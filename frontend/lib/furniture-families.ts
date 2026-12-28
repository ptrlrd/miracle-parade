import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { listEntitiesFor } from "@/lib/api";
import { BACKEND_TAG, backendGetShared, backendUrl, deferDuringBuild } from "@/lib/backend";
import type { DataTable } from "@/lib/data-tables";
import { isIndexedPath } from "@/lib/index-policy";
import { listingsFromTable, SHOP_TABLE, type ShopListing } from "@/lib/shop-listing";
import type { Furniture } from "@/types/game-data";

const NOTES = ["Do", "Re", "Mi", "Fa", "So", "La", "Ti", "Do (High)"];
const SIZES = ["Small", "Medium", "Large"];
const COLORS: ReadonlySet<string> = new Set([
  ..."White Black Gray Grey Red Orange Yellow Green Blue Purple Pink Brown Mint Teal Lavender Ginger Calico Tabby".split(" "),
  ..."Ink-Gray Dark Light Wooden Darkwood Lightwood Bluewood Teak Golden Silver Bronze Iron".split(" "),
]);
const NUMBER = /^#?(\d+)$/;
const ROMAN = ["I", "II", "III", "IV", "V"];
const LABEL_END = ":";
const STEM_WORDS = 2;
const FEWEST_MEMBERS = 2;
const LEADS_BY_SEARCH: ReadonlySet<string> = new Set(["music-tile-re", "surprise-gift-box-2"]);

const WALL = "Wall";
const FLOORING = "Flooring";
const SURFACE_WORDS = /\s+(?:Wallpaper|Wall|Flooring)$/;

export type FamilyDifference = "number" | "note" | "size" | "color";

export interface FurnitureFamily {
  stem: string;
  differs: FamilyDifference;
  lead: string;
  members: string[];
}

export interface FurnitureGroups {
  families: FurnitureFamily[];
  pairs: [wall: string, floor: string][];
}

type Piece = Pick<Furniture, "id" | "slug" | "name" | "catalogNo" | "description" | "subCategory" | "setTheme" | "sources" | "recipe">;

interface Variant {
  piece: Piece;
  word: string;
}

function numberOf(word: string): number | null {
  const digits = NUMBER.exec(word)?.[1];
  if (digits) return Number(digits);
  const roman = ROMAN.indexOf(word);
  return roman < 0 ? null : roman + 1;
}

function differenceOf(word: string): FamilyDifference | null {
  if (NOTES.includes(word)) return "note";
  if (SIZES.includes(word)) return "size";
  if (COLORS.has(word)) return "color";
  return numberOf(word) === null ? null : "number";
}

function patterns(name: string): { stem: string; key: string; word: string }[] {
  const labelAt = name.indexOf(`${LABEL_END} `);
  if (labelAt > 0) {
    const stem = name.slice(0, labelAt);
    return [{ stem, key: `${stem}${LABEL_END}`, word: name.slice(labelAt + 2) }];
  }
  const words = name.split(/\s+/);
  return words.map((word, at) => {
    const rest = words.filter((_, index) => index !== at);
    return {
      stem: rest.filter((each) => each !== "No.").join(" "),
      key: [...words.slice(0, at), "*", ...words.slice(at + 1)].join(" "),
      word,
    };
  });
}

function origins(piece: Piece, listings: readonly ShopListing[]): string[] {
  return [
    ...(piece.setTheme.value ? [`set ${piece.setTheme.value}`] : []),
    ...(piece.sources?.value ?? []).flatMap((line) => (line.label.eng ? [`source ${line.label.eng}`] : [])),
    ...listings.map((listing) => `source ${listing.shop}`),
    ...(piece.recipe ? ["recipe"] : []),
  ];
}

function sharedByMost(held: readonly (readonly string[])[]): boolean {
  return held.some((own) => own.some((origin) => held.filter((other) => other.includes(origin)).length * 2 > held.length));
}

function commonest(kinds: readonly FamilyDifference[]): FamilyDifference {
  return [...kinds].sort((a, b) => kinds.filter((kind) => kind === b).length - kinds.filter((kind) => kind === a).length)[0];
}

function placeOf(word: string): number {
  const known = [NOTES.indexOf(word), SIZES.indexOf(word)].find((at) => at >= 0);
  return known ?? numberOf(word) ?? 0;
}

export function furnitureFamilies(
  pieces: readonly Piece[],
  listings: ReadonlyMap<string, readonly ShopListing[]> = new Map(),
): FurnitureFamily[] {
  const groups = new Map<string, { stem: string; variants: Variant[] }>();
  for (const piece of pieces) {
    for (const { stem, key, word } of patterns((piece.name.eng ?? "").trim())) {
      if (stem.split(" ").length < STEM_WORDS) continue;
      const id = `${piece.subCategory ?? ""}|${key}`;
      const group = groups.get(id) ?? { stem, variants: [] };
      group.variants.push({ piece, word });
      groups.set(id, group);
    }
  }
  const taken = new Set<string>();
  const families: FurnitureFamily[] = [];
  for (const { stem, variants } of [...groups.values()].sort((a, b) => b.variants.length - a.variants.length)) {
    const kinds = variants.flatMap(({ word }) => differenceOf(word) ?? []);
    if (variants.length < FEWEST_MEMBERS || kinds.length * 2 <= variants.length) continue;
    if (variants.some(({ piece }) => taken.has(piece.id))) continue;
    if (!sharedByMost(variants.map(({ piece }) => origins(piece, listings.get(piece.id) ?? [])))) continue;
    const members = [...variants]
      .sort((a, b) => placeOf(a.word) - placeOf(b.word) || a.piece.catalogNo - b.piece.catalogNo)
      .map(({ piece }) => piece);
    for (const { id } of members) taken.add(id);
    const lead =
      members.find(({ slug }) => LEADS_BY_SEARCH.has(slug)) ??
      members.find(({ slug }) => isIndexedPath(`/furniture/${slug}`)) ??
      members[0];
    families.push({ stem, differs: commonest(kinds), lead: lead.id, members: members.map(({ id }) => id) });
  }
  return families;
}

type PairKey = (piece: Piece) => string;

const PAIR_KEYS: readonly PairKey[] = [
  (piece) => piece.setTheme.value ?? "",
  (piece) => (piece.name.eng ?? "").replace(SURFACE_WORDS, ""),
  (piece) => piece.description.eng ?? "",
];

export function surfacePairs(pieces: readonly Piece[]): [wall: string, floor: string][] {
  const walls = pieces.filter((piece) => piece.subCategory === WALL);
  const floors = pieces.filter((piece) => piece.subCategory === FLOORING);
  const pairs: [string, string][] = [];
  const free = (piece: Piece) => !pairs.some((pair) => pair.includes(piece.id));
  for (const keyOf of PAIR_KEYS) {
    for (const wall of walls.filter(free)) {
      const key = keyOf(wall);
      const [floor, ...more] = key ? floors.filter((piece) => keyOf(piece) === key) : [];
      const alone = walls.filter((piece) => keyOf(piece) === key).length === 1;
      if (floor && more.length === 0 && alone && free(floor)) pairs.push([wall.id, floor.id]);
    }
  }
  return pairs;
}

export function groupFurniture(pieces: readonly Piece[], shops: DataTable | null): FurnitureGroups {
  return {
    families: furnitureFamilies(pieces, listingsFromTable(shops, DEFAULT_LOCALE)),
    pairs: surfacePairs(pieces),
  };
}

async function cachedGroups(): Promise<FurnitureGroups> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  const [pieces, shops] = await Promise.all([
    listEntitiesFor("furniture", DEFAULT_LOCALE),
    backendGetShared<DataTable>(`/api/datasets/${SHOP_TABLE}?langs=${DEFAULT_LOCALE}`),
  ]);
  return groupFurniture(pieces, shops);
}

const NO_GROUPS: FurnitureGroups = { families: [], pairs: [] };

export async function furnitureGroups(): Promise<FurnitureGroups> {
  if (!backendUrl()) return groupFurniture(await listEntitiesFor("furniture", DEFAULT_LOCALE), null);
  await deferDuringBuild();
  return cachedGroups().catch(() => NO_GROUPS);
}

export function familyOf(groups: FurnitureGroups, id: string): FurnitureFamily | null {
  return groups.families.find((family) => family.members.includes(id)) ?? null;
}

export function pairOf(groups: FurnitureGroups, id: string): string | null {
  const pair = groups.pairs.find((each) => each.includes(id));
  return pair ? (pair[0] === id ? pair[1] : pair[0]) : null;
}
