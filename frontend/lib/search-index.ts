import type { SearchGroup, SearchResult } from "@/lib/api";
import { COMMUNITY_ROOT, communityPageHref } from "@/lib/community";
import type { EntityKind } from "@/types/game-data";

export interface IndexEntry {
  id: string;
  kind: EntityKind;
  slug: string;
  name: string;
  catalogNo: number;
  alt?: string;
  description?: string;
  icon?: string;
  category?: string;
  biome?: string;
  output?: { kind: EntityKind; id: string };
  sectionSlug?: string;
}

export interface PreparedEntry {
  entry: IndexEntry;
  names: string[];
  words: string[];
  description: string;
}

const SECTION: Record<string, string> = {
  neighbor: "neighbors",
  critter: "gallery",
  crop: "gallery",
  forage: "gallery",
  furniture: "furniture",
  clothing: "clothing",
  recipe: "recipes",
  planetoid: "starsea",
  currency: "currencies",
  shop: "shops",
  banner: "starsea-call",
  "furniture-set": "furniture-sets",
  "outfit-set": "outfit-sets",
  item: "items",
  islet: "islets",
  guide: "guides",
};

const EXACT = 100;
const PREFIX = 80;
const WORD_PREFIX = 60;
const INSIDE = 40;
const TYPO = 20;
const DESCRIPTION = 10;

export function normalizeQuery(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function isSpaceless(text: string): boolean {
  return [...text].some((char) => char.codePointAt(0)! > 0x24f);
}

export function prepareIndex(entries: IndexEntry[]): PreparedEntry[] {
  return entries.map((entry) => {
    const names = [entry.name, entry.alt ?? ""].filter(Boolean).map(normalizeQuery);
    return {
      entry,
      names,
      words: names.flatMap((name) => name.split(/[^\p{L}\p{N}]+/u)).filter(Boolean),
      description: normalizeQuery(entry.description ?? ""),
    };
  });
}

function allowedTypos(length: number): number {
  if (length < 4) return 0;
  return length < 8 ? 1 : 2;
}

export function withinTypos(a: string, b: string, limit: number): boolean {
  if (Math.abs(a.length - b.length) > limit) return false;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      row.push(value);
      if (value < best) best = value;
    }
    if (best > limit) return false;
    previous = row;
  }
  return previous[b.length] <= limit;
}

function exactPoints(item: PreparedEntry, q: string, spaceless: boolean): number {
  if (item.names.some((name) => name === q)) return EXACT;
  if (item.names.some((name) => name.startsWith(q))) return PREFIX;
  if (item.words.some((word) => word.startsWith(q))) return WORD_PREFIX;
  if (item.names.some((name) => name.includes(q))) return INSIDE;
  if (q.length >= (spaceless ? 2 : 3) && item.description) {
    const hit = spaceless
      ? item.description.includes(q)
      : item.description.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(q));
    if (hit) return DESCRIPTION;
  }
  return 0;
}

function typoPoints(item: PreparedEntry, q: string, limit: number): number {
  const hit = item.words.some(
    (word) =>
      withinTypos(q, word, limit) ||
      (word.length > q.length && withinTypos(q, word.slice(0, q.length), limit)),
  );
  return hit ? TYPO : 0;
}

function entryHref(entry: IndexEntry): string {
  if ((entry.kind as string) === "page") {
    return entry.sectionSlug ? communityPageHref(entry.sectionSlug, entry.slug) : COMMUNITY_ROOT;
  }
  return `/${SECTION[entry.kind]}/${encodeURIComponent(entry.slug)}`;
}

function toResult(entry: IndexEntry): SearchResult {
  return {
    ref: { kind: entry.kind, id: entry.id },
    id: entry.id,
    kind: entry.kind,
    slug: entry.slug,
    name: entry.name,
    description: entry.description ?? "",
    href: entryHref(entry),
    catalogNo: entry.catalogNo,
    art: {
      id: entry.id,
      kind: entry.kind,
      ...(entry.icon ? { icon: entry.icon } : {}),
      ...(entry.category ? { category: entry.category } : {}),
      ...(entry.biome ? { biome: entry.biome } : {}),
      ...(entry.output ? { output: entry.output } : {}),
    },
    ...(entry.category ? { category: entry.category } : {}),
    ...(entry.icon ? { icon: entry.icon } : {}),
  };
}

export function searchIndex(index: PreparedEntry[], query: string, perGroup: number): SearchGroup[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const spaceless = isSpaceless(q);
  let scored = index
    .map((item) => ({ item, points: exactPoints(item, q, spaceless) }))
    .filter((hit) => hit.points > 0);
  const limit = spaceless || q.includes(" ") ? 0 : allowedTypos(q.length);
  if (limit > 0 && !scored.some((hit) => hit.points > DESCRIPTION)) {
    const close = index
      .map((item) => ({ item, points: typoPoints(item, q, limit) }))
      .filter((hit) => hit.points > 0);
    scored = [...close, ...scored];
  }
  const byKind = new Map<EntityKind, { item: PreparedEntry; points: number }[]>();
  for (const hit of scored) {
    const list = byKind.get(hit.item.entry.kind) ?? [];
    list.push(hit);
    byKind.set(hit.item.entry.kind, list);
  }
  return [...byKind.entries()]
    .map(([kind, hits]) => {
      const top = hits
        .sort((a, b) => b.points - a.points || a.item.entry.catalogNo - b.item.entry.catalogNo)
        .slice(0, perGroup);
      return { kind, best: top[0].points, results: top.map((hit) => toResult(hit.item.entry)) };
    })
    .sort((a, b) => b.best - a.best)
    .map(({ kind, results }) => ({ kind, results }));
}

const loaded = new Map<string, Promise<PreparedEntry[]>>();

export function loadSearchIndex(locale: string): Promise<PreparedEntry[]> {
  const known = loaded.get(locale);
  if (known) return known;
  const pending = fetch(`/search-index/${locale}.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`search index ${response.status}`);
      return response.json() as Promise<IndexEntry[]>;
    })
    .then((entries) => {
      if (entries.length === 0) throw new Error("search index is empty");
      return prepareIndex(entries);
    });
  pending.catch(() => loaded.delete(locale));
  loaded.set(locale, pending);
  return pending;
}
