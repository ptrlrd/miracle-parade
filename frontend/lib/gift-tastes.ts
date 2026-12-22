import type { ArtSource } from "@/lib/placeholder-art";
import type { ExtraDetail, Localized, TagId } from "@/types/game-data";

export interface TasteList {
  segment: "furniture" | "clothing";
  href: string;
  count: number;
}

export interface TasteTag {
  key: string;
  name: string;
  segments: TasteList["segment"][];
}

export interface TasteItem {
  key: string;
  name: string;
  href: string;
  art: ArtSource;
}

export interface GiftThing {
  key: string;
  name: string;
  href?: string;
  art?: ArtSource;
  lists?: TasteList[];
}

export interface GiftNeighbor {
  id: string;
  name: string;
  href: string;
  art: ArtSource;
  loved: GiftThing[];
  liked: GiftThing[];
  alsoLikes: GiftThing[];
  disliked: GiftThing[];
  alsoDislikes: GiftThing[];
  likedTags?: GiftThing[];
  dislikedTags?: GiftThing[];
  likedTagIds?: readonly TagId[];
  dislikedTagIds?: readonly TagId[];
  giftable?: boolean;
  noProfile?: boolean;
}

export interface GiftCarrier {
  key: string;
  name: string;
  href?: string;
  art?: ArtSource;
  tags: readonly TagId[];
}

export interface GiftEntry {
  thing: GiftThing;
  loves: GiftNeighbor[];
  likes: GiftNeighbor[];
  dislikes: GiftNeighbor[];
}

export const ALSO_LIKES = "also likes";
export const ALSO_DISLIKES = "also dislikes";

export function splitTastes(text: string): string[] {
  const seen = new Set<string>();
  const tastes: string[] = [];
  for (const part of text.split(/[,、，;]/)) {
    const taste = part.trim();
    const key = taste.toLowerCase();
    if (!taste || seen.has(key)) continue;
    seen.add(key);
    tastes.push(taste);
  }
  return tastes;
}

export function tasteThings(
  extra: readonly ExtraDetail[] | undefined,
  label: string,
  read: (text: Localized) => string,
): GiftThing[] {
  const rows = (extra ?? []).filter((row) => (row.label.eng ?? "").trim().toLowerCase() === label);
  return splitTastes(rows.map((row) => read(row.value)).join(",")).map((name) => ({
    key: `taste:${name.toLowerCase()}`,
    name,
  }));
}

export function hasGiftData(neighbor: GiftNeighbor): boolean {
  return (
    neighbor.loved.length +
      neighbor.liked.length +
      neighbor.alsoLikes.length +
      neighbor.disliked.length +
      neighbor.alsoDislikes.length +
      (neighbor.likedTags?.length ?? 0) +
      (neighbor.dislikedTags?.length ?? 0) >
    0
  );
}

export function lacksGiftData(neighbor: GiftNeighbor): boolean {
  return !hasGiftData(neighbor) && neighbor.giftable !== false && !neighbor.noProfile;
}

export const TASTE_PREFIXES = ["taste:", "tag:"] as const;

export function isTasteKey(key: string): boolean {
  return TASTE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function whoWants(
  carrier: GiftCarrier,
  neighbors: readonly GiftNeighbor[],
): Pick<GiftEntry, "loves" | "likes" | "dislikes"> {
  const has = (ids: readonly TagId[] | undefined) => (ids ?? []).some((id) => carrier.tags.includes(id));
  const named = (things: readonly GiftThing[]) => things.some((thing) => thing.key === carrier.key);
  return {
    loves: neighbors.filter((neighbor) => named(neighbor.loved)),
    likes: neighbors.filter((neighbor) => named(neighbor.liked) || has(neighbor.likedTagIds)),
    dislikes: neighbors.filter((neighbor) => named(neighbor.disliked) || has(neighbor.dislikedTagIds)),
  };
}

export const CARRIER_LIMIT = 24;

export function carrierEntries(
  carriers: readonly GiftCarrier[],
  neighbors: readonly GiftNeighbor[],
  query: string,
): GiftEntry[] {
  const needle = query.normalize("NFKD").trim().toLowerCase();
  if (!needle) return [];
  const entries: GiftEntry[] = [];
  for (const carrier of carriers) {
    if (!carrier.name.normalize("NFKD").toLowerCase().includes(needle)) continue;
    const wants = whoWants(carrier, neighbors);
    if (wants.loves.length + wants.likes.length + wants.dislikes.length === 0) continue;
    const { name, key, href, art } = carrier;
    entries.push({ thing: { key, name, href, art }, ...wants });
    if (entries.length >= CARRIER_LIMIT) break;
  }
  return entries;
}

export function giftIndex(neighbors: readonly GiftNeighbor[]): GiftEntry[] {
  const entries = new Map<string, GiftEntry>();
  const note = (
    things: readonly GiftThing[],
    neighbor: GiftNeighbor,
    feeling: "loves" | "likes" | "dislikes",
  ) => {
    for (const thing of things) {
      let entry = entries.get(thing.key);
      if (!entry) {
        entry = { thing, loves: [], likes: [], dislikes: [] };
        entries.set(thing.key, entry);
      }
      if (!entry[feeling].includes(neighbor)) entry[feeling].push(neighbor);
    }
  };
  for (const neighbor of neighbors) {
    note(neighbor.loved, neighbor, "loves");
    note(neighbor.liked, neighbor, "likes");
    note(neighbor.alsoLikes, neighbor, "likes");
    note(neighbor.disliked, neighbor, "dislikes");
    note(neighbor.alsoDislikes, neighbor, "dislikes");
    note(neighbor.likedTags ?? [], neighbor, "likes");
    note(neighbor.dislikedTags ?? [], neighbor, "dislikes");
  }
  const fans = (entry: GiftEntry) => entry.loves.length + entry.likes.length + entry.dislikes.length;
  return [...entries.values()].sort(
    (a, b) =>
      b.loves.length - a.loves.length || fans(b) - fans(a) || a.thing.name.localeCompare(b.thing.name, undefined, { sensitivity: "base" }),
  );
}

export function matchGifts(entries: readonly GiftEntry[], query: string): GiftEntry[] {
  const needle = query.normalize("NFKD").trim().toLowerCase();
  if (!needle) return [...entries];
  return entries.filter((entry) =>
    entry.thing.name.normalize("NFKD").toLowerCase().includes(needle),
  );
}

const WIDE_SCRIPT = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;
const WIDE_UNITS = 1.9;
const FOUR_ACROSS_UNITS = 10;

function textUnits(text: string): number {
  let units = 0;
  for (const char of text) units += WIDE_SCRIPT.test(char) ? WIDE_UNITS : 1;
  return units;
}

export function fitsTwoLines(name: string, perLine: number): boolean {
  let lines = 1;
  let used = 0;
  for (const word of name.trim().split(/\s+/)) {
    let units = textUnits(word);
    const breakable = WIDE_SCRIPT.test(word);
    if (!breakable && units > perLine) return false;
    const gap = used > 0 ? 1 : 0;
    if (!breakable) {
      if (used + gap + units > perLine) {
        lines += 1;
        used = units;
      } else {
        used += gap + units;
      }
    } else {
      let room = perLine - used - gap;
      while (units > room) {
        units -= Math.max(room, 0);
        lines += 1;
        room = perLine;
        used = 0;
      }
      used += units + (used > 0 ? gap : 0);
    }
    if (lines > 2) return false;
  }
  return true;
}

export function lovesAcross(names: readonly string[]): 3 | 4 {
  return names.every((name) => fitsTwoLines(name, FOUR_ACROSS_UNITS)) ? 4 : 3;
}

export function tasteTag(thing: GiftThing): TasteTag {
  const segments = (thing.lists ?? []).filter((list) => list.count > 0).map((list) => list.segment);
  return { key: thing.key, name: thing.name, segments };
}

export function tasteItem(thing: GiftThing): TasteItem[] {
  return thing.href && thing.art ? [{ key: thing.key, name: thing.name, href: thing.href, art: thing.art }] : [];
}
