import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { GUIDE_ALIASES, NEIGHBOR_ALIASES } from "@/lib/address-aliases";
import { entityHref, KIND_SEGMENT, SEGMENT_KINDS, type RouteSegment } from "@/lib/entity-links";
import { PAGE_ROUTES } from "@/lib/route-table";
import type { EntityKind } from "@/types/game-data";

export type NameRow = readonly [kind: string, slug: string, names: Readonly<Record<string, string>>];

export interface Target {
  kind: string;
  slug: string;
  segment: string;
  href: string;
}

export interface Suggestion extends Target {
  name: string;
}

interface Entry extends Target {
  names: Readonly<Record<string, string>>;
  nameKeys: Readonly<Record<string, string>>;
  slugKey: string;
}

export interface NameLookup {
  entries: readonly Entry[];
  exact: ReadonlyMap<string, readonly number[]>;
  guides: ReadonlyMap<string, number>;
  byAddress: ReadonlyMap<string, number>;
  grams: ReadonlyMap<string, readonly number[]>;
  localeGrams: Map<string, ReadonlyMap<string, readonly number[]>>;
}

export interface SuggestionStats {
  visited: number;
}

export const MAX_GUESS_PATH = 300;
export const SIMILAR_HEADER = "x-mp-similar";
const MAX_QUERIES = 3;
const MAX_QUERY_TOKENS = 6;
const MAX_QUERY_GRAMS = 12;
export const MAX_VISITED = 300;
export const SHOWN_SUGGESTIONS = 5;
const MAX_SEGMENTS = 8;
const MAX_QUERY_KEY = 60;
const SLUG_SHAPE = /^[\p{L}\p{M}\p{N}-]+$/u;
const GUIDES = "guides";
const MIN_SUGGESTED = 30;
const TOKEN_MIN = 3;
const STOP_TOKENS: ReadonlySet<string> = new Set([
  "the",
  "and",
  "for",
  "how",
  "you",
  "your",
  "are",
  "can",
  "get",
  "what",
  "with",
  "from",
  "that",
  "this",
  "game",
  "petit",
  "planet",
  "guide",
  "list",
  "all",
  "new",
]);

const GUESSABLE_PAGES: ReadonlySet<string> = new Set([GUIDES, "systems"]);
const OWNED_FIRST_SEGMENTS: ReadonlySet<string> = new Set(
  PAGE_ROUTES.flatMap((route) => route.split("/")[1] ?? []).filter((first) => !GUESSABLE_PAGES.has(first)),
);
const SECTION_FIRST_SEGMENTS: ReadonlySet<string> = new Set(Object.keys(SEGMENT_KINDS));

export function addressKey(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .join("-");
}

function segmentOf(kind: string): string | null {
  if (kind === "guide") return GUIDES;
  return KIND_SEGMENT[kind as EntityKind] ?? null;
}

export function buildLookup(rows: readonly NameRow[]): NameLookup {
  const entries: Entry[] = [];
  const exact = new Map<string, number[]>();
  const guides = new Map<string, number>();
  const byAddress = new Map<string, number>();
  for (const [kind, slug, names] of rows) {
    const segment = segmentOf(kind);
    if (!segment || typeof slug !== "string" || !SLUG_SHAPE.test(slug)) continue;
    const address = `${segment}/${slug}`;
    if (byAddress.has(address)) continue;
    const nameKeys: Record<string, string> = {};
    for (const [locale, text] of Object.entries(names ?? {})) {
      if (typeof text === "string") nameKeys[locale] = addressKey(text);
    }
    const index = entries.length;
    entries.push({
      kind,
      slug,
      segment,
      href: entityHref({ kind: kind as EntityKind, slug }),
      names: names ?? {},
      nameKeys,
      slugKey: addressKey(slug),
    });
    byAddress.set(address, index);
    if (segment === GUIDES) guides.set(slug, index);
    for (const key of new Set([...Object.values(nameKeys), addressKey(slug)])) {
      if (!key) continue;
      const held = exact.get(key);
      if (held) held.push(index);
      else exact.set(key, [index]);
    }
  }
  const grams = new Map<string, number[]>();
  entries.forEach((entry, index) => {
    for (const key of [entry.nameKeys[DEFAULT_LOCALE], entry.slugKey]) addGrams(grams, key, index);
  });
  return { entries, exact, guides, byAddress, grams, localeGrams: new Map() };
}

function gramsOf(key: string, wide: boolean): Set<string> {
  const chars = Array.from(key);
  const size = wide ? 2 : 3;
  const found = new Set<string>();
  for (let at = 0; at + size <= chars.length; at++) found.add(chars.slice(at, at + size).join(""));
  return found;
}

function addGrams(into: Map<string, number[]>, key: string | undefined, index: number): void {
  if (!key) return;
  const sizes = hasWideLetters(key) ? [true, false] : [false];
  for (const wide of sizes) {
    for (const gram of gramsOf(key, wide)) {
      const held = into.get(gram);
      if (held) {
        if (held[held.length - 1] !== index) held.push(index);
      } else into.set(gram, [index]);
    }
  }
}

function gramsFor(lookup: NameLookup, locale: string): ReadonlyMap<string, readonly number[]> | null {
  if (locale === DEFAULT_LOCALE) return null;
  let own = lookup.localeGrams.get(locale);
  if (!own) {
    const built = new Map<string, number[]>();
    lookup.entries.forEach((entry, index) => {
      if (entry.nameKeys[locale] !== entry.nameKeys[DEFAULT_LOCALE]) addGrams(built, entry.nameKeys[locale], index);
    });
    own = built;
    lookup.localeGrams.set(locale, own);
  }
  return own;
}

function candidatesFor(lookup: NameLookup, locale: string, queries: readonly Query[]): number[] {
  const tables = [lookup.grams, gramsFor(lookup, locale)].filter((table) => table !== null);
  const share = Math.max(1, Math.floor(MAX_VISITED / Math.max(1, queries.length)));
  const seen = new Set<number>();
  for (const query of queries) {
    const wanted = [...gramsOf(query.key, hasWideLetters(query.key))];
    const lists = wanted.flatMap((gram) => tables.map((table) => table.get(gram)).filter((list) => list !== undefined));
    lists.sort((a, b) => a.length - b.length);
    const mine = new Set<number>();
    for (const list of lists.slice(0, MAX_QUERY_GRAMS)) {
      for (const index of list) {
        if (mine.size >= share) break;
        mine.add(index);
      }
    }
    for (const index of mine) seen.add(index);
  }
  return [...seen];
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function addressSegments(path: string): string[] | null {
  if (path.length > MAX_GUESS_PATH) return null;
  const parts = path.split("/").filter(Boolean);
  if (parts.length < 2 || parts.length > MAX_SEGMENTS) return null;
  return parts.map(safeDecode);
}

export function mayGuess(first: string): boolean {
  return first === GUIDES || SECTION_FIRST_SEGMENTS.has(first) || !OWNED_FIRST_SEGMENTS.has(first);
}

function inSection(entry: Entry, first: string): boolean {
  if (entry.segment === first) return true;
  return SECTION_FIRST_SEGMENTS.has(first) && SEGMENT_KINDS[first as RouteSegment].includes(entry.kind as EntityKind);
}

function guideByKey(lookup: NameLookup, key: string): Entry | null {
  const slug = GUIDE_ALIASES[key] ?? key;
  const index = lookup.guides.get(slug);
  return index === undefined ? null : lookup.entries[index];
}

function entryAt(lookup: NameLookup, segment: string, slug: string): Entry | null {
  const index = lookup.byAddress.get(`${segment}/${slug}`);
  return index === undefined ? null : lookup.entries[index];
}

function target(entry: Entry): Target {
  const { kind, slug, segment, href } = entry;
  return { kind, slug, segment, href };
}

export function guessTarget(lookup: NameLookup, path: string): Target | null {
  const segments = addressSegments(path);
  if (!segments) return null;
  const first = segments[0];
  if (!mayGuess(first)) return null;
  const current = `${first}/${segments.slice(1).join("/")}`;
  const done = (entry: Entry | null): Target | null =>
    entry && `${entry.segment}/${entry.slug}` !== current ? target(entry) : null;

  if (first === GUIDES) {
    const words = segments[1].trim().split(/[\s+]+/);
    if (words.length > 1) {
      const guide = guideByKey(lookup, addressKey(words[0]));
      if (guide) return done(guide);
    }
  }

  const key = addressKey(segments[segments.length - 1]);
  if (!key || key.length > MAX_QUERY_KEY * 2) return null;

  if (first === GUIDES && segments.length === 2) {
    const alias = GUIDE_ALIASES[key];
    const guide = alias ? guideByKey(lookup, alias) : null;
    if (guide) return done(guide);
  }
  if ((first === "neighbors" || first === "npcs") && segments.length === 2) {
    const alias = NEIGHBOR_ALIASES[key];
    const neighbor = alias ? entryAt(lookup, "neighbors", alias) : null;
    if (neighbor) return done(neighbor);
  }

  const found = [...new Set(lookup.exact.get(key) ?? [])].map((index) => lookup.entries[index]);
  const sameSection = found.filter((entry) => inSection(entry, first));
  if (sameSection.length === 1) return done(sameSection[0]);
  if (sameSection.length === 0 && found.length === 1) return done(found[0]);
  return null;
}

function tokensOf(key: string): string[] {
  return key.split("-").filter((token) => token.length >= TOKEN_MIN && !STOP_TOKENS.has(token));
}

function hasWideLetters(key: string): boolean {
  for (const char of key) if (char.codePointAt(0)! > 0x24f) return true;
  return false;
}

function withinDistance(a: string, b: string, allowed: number): boolean {
  if (Math.abs(a.length - b.length) > allowed) return false;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row++) {
    const current = [row];
    let best = row;
    for (let column = 1; column <= b.length; column++) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      const value = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + cost);
      current.push(value);
      if (value < best) best = value;
    }
    if (best > allowed) return false;
    previous = current;
  }
  return previous[b.length] <= allowed;
}

interface Query {
  key: string;
  tokens: readonly string[];
  shortest: number;
}

function hasToken(key: string, token: string): boolean {
  let at = key.indexOf(token);
  while (at >= 0) {
    const end = at + token.length;
    if ((at === 0 || key[at - 1] === "-") && (end === key.length || key[end] === "-")) return true;
    at = key.indexOf(token, at + 1);
  }
  return false;
}

function closeness(query: Query, key: string | undefined): number {
  if (!key) return 0;
  const own = query.key;
  if (key === own) return 100;
  if (Math.min(own.length, key.length) >= query.shortest) {
    if (key.startsWith(own) || own.startsWith(key)) return 80;
    if (key.includes(own) || own.includes(key)) return 60;
  }
  if (own.length >= 5 && own.charCodeAt(0) === key.charCodeAt(0)) {
    const allowed = own.length >= 8 ? 2 : 1;
    if (Math.abs(own.length - key.length) <= allowed && withinDistance(own, key, allowed)) return 50;
  }
  let shared = 0;
  for (const token of query.tokens) if (hasToken(key, token)) shared++;
  if (shared === 0) return 0;
  if (shared === query.tokens.length) return 40;
  const ownTokens = tokensOf(key);
  return ownTokens.length > 0 && ownTokens.every((token) => hasToken(own, token)) ? 35 : 0;
}

export function suggestionsAt(
  lookup: NameLookup,
  addresses: readonly string[],
  locale: Locale,
  limit = 5,
): Suggestion[] {
  const found: Suggestion[] = [];
  for (const address of addresses.slice(0, limit)) {
    const index = lookup.byAddress.get(address);
    if (index === undefined) continue;
    const entry = lookup.entries[index];
    found.push({ ...target(entry), name: nameOf(entry, locale) });
  }
  return found;
}

export function suggestionsFor(
  lookup: NameLookup,
  path: string,
  locale: Locale,
  limit = 5,
  stats?: SuggestionStats,
): Suggestion[] {
  const segments = addressSegments(path);
  if (!segments || !mayGuess(segments[0])) return [];
  const first = segments[0];
  const queries: Query[] = segments
    .slice(1, 1 + MAX_QUERIES)
    .map((segment) => addressKey(segment).slice(0, MAX_QUERY_KEY))
    .filter((key) => (hasWideLetters(key) ? key.length >= 2 : key.length >= 3))
    .map((key) => ({
      key,
      tokens: tokensOf(key).slice(0, MAX_QUERY_TOKENS),
      shortest: hasWideLetters(key) ? 2 : 4,
    }));
  if (queries.length === 0) return [];
  const aliased = new Set<string>();
  if (first === GUIDES) {
    for (const { key } of queries) {
      const guide = guideByKey(lookup, key);
      if (guide) aliased.add(guide.slug);
    }
  }
  const scored: { entry: Entry; points: number }[] = [];
  const candidates = candidatesFor(lookup, locale, queries);
  for (const slug of aliased) {
    const index = lookup.byAddress.get(`${GUIDES}/${slug}`);
    if (index !== undefined && !candidates.includes(index)) candidates.push(index);
  }
  if (stats) stats.visited = candidates.length;
  for (const index of candidates) {
    const entry = lookup.entries[index];
    let points = entry.segment === GUIDES && aliased.has(entry.slug) ? 100 : 0;
    const own = entry.nameKeys[locale];
    const english = entry.nameKeys[DEFAULT_LOCALE];
    for (const query of queries) {
      const found = Math.max(
        closeness(query, own),
        own === english ? 0 : closeness(query, english),
        closeness(query, entry.slugKey),
      );
      if (found > points) points = found;
    }
    if (points >= MIN_SUGGESTED) scored.push({ entry, points: points + (inSection(entry, first) ? 5 : 0) });
  }
  scored.sort((a, b) => b.points - a.points || nameOf(a.entry, locale).length - nameOf(b.entry, locale).length);
  const shown = new Set<string>();
  const picked: Suggestion[] = [];
  for (const { entry } of scored) {
    const page = entry.href.split("#")[0];
    if (shown.has(page)) continue;
    shown.add(page);
    picked.push({ ...target(entry), name: nameOf(entry, locale) });
    if (picked.length === limit) break;
  }
  return picked;
}

function nameOf(entry: Entry, locale: Locale): string {
  return entry.names[locale] || entry.names[DEFAULT_LOCALE] || Object.values(entry.names)[0] || entry.slug;
}
