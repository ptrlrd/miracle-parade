import type { ArtSource } from "@/lib/placeholder-art";
import type { ExtraDetail, Localized } from "@/types/game-data";

export interface GiftThing {
  key: string;
  name: string;
  href?: string;
  art?: ArtSource;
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
      neighbor.alsoDislikes.length >
    0
  );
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
