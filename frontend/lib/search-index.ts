import type { SearchGroup, SearchResult } from "@/lib/api";
import { COMMUNITY_ROOT, communityPageHref } from "@/lib/community";
import { inspoCardPath, type HasFurniture } from "@/lib/inspo";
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
  drops?: string[];
  from?: string[];
  fromAlt?: string[];
  fromKinds?: number;
}

export interface PreparedEntry {
  entry: IndexEntry;
  names: string[];
  words: string[];
  description: string;
  compactNames: string[];
  compactDescription: string;
  sources: string[];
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
const ALL_WORDS = 35;
const SOURCE = 30;
const TYPO = 20;
const DESCRIPTION = 10;
const ID_EXACT = 300;
const ID_PREFIX = 5;
const MIN_ID_DIGITS = 2;
const CATALOG_EXACT = 300;

export function itemNumber(id: unknown): string | null {
  if (typeof id !== "string") return null;
  const dot = id.indexOf(".");
  if (dot < 0) return null;
  const rest = id.slice(dot + 1);
  return /^\d+$/.test(rest) ? rest : null;
}

function numberPoints(entry: IndexEntry, q: string): { points: number; by: "id" | "catalog" } | null {
  if (q.startsWith("#")) {
    return String(entry.catalogNo) === q.slice(1) ? { points: CATALOG_EXACT, by: "catalog" } : null;
  }
  const number = itemNumber(entry.id);
  if (!number || q.length < MIN_ID_DIGITS) return null;
  if (number === q) return { points: ID_EXACT, by: "id" };
  if (number.startsWith(q)) return { points: ID_PREFIX, by: "id" };
  return null;
}

export function normalizeQuery(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

const QUOTE_MARKS = /["\u201C\u201D\u201E\u201F\u00AB\u00BB\u2039\u203A\u300C-\u300F\u301D-\u301F\uFF02\u300A\u300B\u3008\u3009\u3010\u3011\u3014\u3015\uFF08\uFF09\uFF3B\uFF3D*<>{}|~\u2026\u2013\u2014]+/g;
const QUOTED_EDGES = /^['\u2019\u2018\u201A\u201B`\u00B4\uFF07]+|['\u2019\u2018\u201A\u201B`\u00B4\uFF07]+$/g;

export function plainQuery(text: string): string {
  return text
    .replace(QUOTE_MARKS, " ")
    .split(/\s+/)
    .map((word) => word.replace(QUOTED_EDGES, ""))
    .filter(Boolean)
    .join(" ");
}

const NOT_LETTERS = /[^\p{L}\p{N}]+/gu;
const MIN_COMPACT = 3;
const MAX_COMPACT_WORDS = 6;

export function compactText(text: string): string {
  return normalizeQuery(text).replace(NOT_LETTERS, "");
}

export function compactWords(query: string): string[] {
  const words = normalizeQuery(query)
    .split(NOT_LETTERS)
    .map(compactText)
    .filter(Boolean);
  const kept = [...new Set(words)].slice(0, MAX_COMPACT_WORDS);
  const joined = kept.join("");
  const latinOnly = [...joined].every((char) => char.codePointAt(0)! <= 0x24f);
  return latinOnly && joined.length < MIN_COMPACT ? [] : kept;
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
      compactNames: names.map(compactText),
      compactDescription: compactText(entry.description ?? ""),
      sources: [...(entry.from ?? []), ...(entry.fromAlt ?? [])].map(normalizeQuery),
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

function comesFrom(item: PreparedEntry, q: string, spaceless: boolean): boolean {
  if (item.sources.length === 0) return false;
  const words = compactWords(q);
  const said = (word: string, name: string) =>
    spaceless
      ? compactText(name).includes(word)
      : name.split(NOT_LETTERS).some((part) => part.startsWith(word));
  return item.sources.some(
    (source) =>
      words.some((word) => said(word, source)) &&
      words.every((word) => said(word, source) || item.names.some((name) => said(word, name))),
  );
}

function foldedPoints(item: PreparedEntry, q: string): number {
  const words = compactWords(q);
  if (words.length === 0) return 0;
  const joined = words.join("");
  if (item.compactNames.some((name) => name === joined)) return EXACT;
  if (item.compactNames.some((name) => name.startsWith(joined))) return PREFIX;
  if (item.compactNames.some((name) => name.includes(joined))) return INSIDE;
  if (item.compactNames.some((name) => words.every((word) => name.includes(word)))) return ALL_WORDS;
  if (words.every((word) => item.compactDescription.includes(word))) return DESCRIPTION;
  return 0;
}

function exactPoints(item: PreparedEntry, q: string, spaceless: boolean): number {
  if (item.names.some((name) => name === q)) return EXACT;
  if (item.names.some((name) => name.startsWith(q))) return PREFIX;
  if (item.words.some((word) => word.startsWith(q))) return WORD_PREFIX;
  if (item.names.some((name) => name.includes(q))) return INSIDE;
  const folded = foldedPoints(item, q);
  if (folded > DESCRIPTION) return folded;
  if (comesFrom(item, q, spaceless)) return SOURCE;
  if (folded > 0) return folded;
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

function entryHref(entry: IndexEntry, hasFurniture: HasFurniture): string {
  if ((entry.kind as string) === "page") {
    return entry.sectionSlug ? communityPageHref(entry.sectionSlug, entry.slug) : COMMUNITY_ROOT;
  }
  return (entry.kind === "recipe" && inspoCardPath(entry.slug, hasFurniture)) || `/${SECTION[entry.kind]}/${encodeURIComponent(entry.slug)}`;
}

function toResult(entry: IndexEntry, hasFurniture: HasFurniture, matchedBy?: "id" | "catalog"): SearchResult {
  return {
    ref: { kind: entry.kind, id: entry.id },
    id: entry.id,
    kind: entry.kind,
    slug: entry.slug,
    name: entry.name,
    description: entry.description ?? "",
    href: entryHref(entry, hasFurniture),
    catalogNo: entry.catalogNo,
    ...(matchedBy ? { matchedBy } : {}),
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
    ...(entry.drops ? { drops: entry.drops } : {}),
    ...(entry.from ? { from: entry.from } : {}),
    ...(entry.fromKinds ? { fromKinds: entry.fromKinds } : {}),
  };
}

export function searchIndex(index: PreparedEntry[], query: string, perGroup: number): SearchGroup[] {
  const q = normalizeQuery(plainQuery(query));
  if (!q) return [];
  const spaceless = isSpaceless(q);
  const catalogOnly = /^#\d+$/.test(q);
  const numeric = catalogOnly || /^\d+$/.test(q);
  let scored = index
    .map((item) => {
      const number = numeric ? numberPoints(item.entry, q) : null;
      const named = catalogOnly ? 0 : exactPoints(item, q, spaceless);
      return {
        item,
        points: Math.max(number?.points ?? 0, named),
        by: number && number.points >= named ? number.by : undefined,
      };
    })
    .filter((hit) => hit.points > 0);
  const limit = spaceless || numeric || q.includes(" ") ? 0 : allowedTypos(q.length);
  if (limit > 0 && !scored.some((hit) => hit.points > DESCRIPTION)) {
    const close = index
      .map((item) => ({ item, points: typoPoints(item, q, limit), by: undefined }))
      .filter((hit) => hit.points > 0);
    scored = [...close, ...scored];
  }
  const hasFurniture: HasFurniture = (slug) =>
    index.some(({ entry }) => entry.kind === "furniture" && entry.slug === slug);
  const byKind = new Map<EntityKind, { item: PreparedEntry; points: number; by?: "id" | "catalog" }[]>();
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
      return { kind, best: top[0].points, results: top.map((hit) => toResult(hit.item.entry, hasFurniture, hit.by)) };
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
