import { relabelRecipes } from "@/lib/produce-meat-labels";
import { ALL_ENTITIES, FIXTURES, updates as UPDATE_FIXTURES } from "@/fixtures";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import {
  backendGet,
  backendGetShared,
  backendGetFresh,
  backendUrl,
  getSlugIndex,
  query as buildQuery,
  type SlugIndex,
} from "@/lib/backend";
import { readCommunitySections, sectionSlugsIn, type CommunitySection } from "@/lib/community";
import {
  entityHref,
  entitySegment,
  inSegment,
  ROUTE_SEGMENTS,
  SEGMENT_KINDS,
  type RouteSegment,
} from "@/lib/entity-links";
import { inspoCardItemSlug, inspoCardPath } from "@/lib/inspo";
import { localize } from "@/lib/localize";
import { currentPath } from "@/lib/moved-routes";
import { buildLookup, type NameLookup, type NameRow } from "@/lib/name-lookup";
import { getDataTable } from "@/lib/data-tables";
import { isletKey, isletPictures, withoutEncounterPrefix } from "@/lib/islets";
import { isBlueprintId, isHandle } from "@/lib/blueprints";
import { completeSetPieces } from "@/lib/sets";
import { VOYAGE_ART_URL } from "@/lib/site";
import { artSource, type ArtSource } from "@/lib/placeholder-art";
import {
  ENTITY_KINDS,
  GALLERY_KINDS,
  type Entity,
  type EntityByKind,
  type EntityKind,
  type EntityRef,
  type GalleryEntity,
  type Localized,
  type Season,
  type UpdateEntry,
} from "@/types/game-data";

function remote(): boolean {
  return backendUrl() !== "";
}


const PUBLIC: { [K in EntityKind]: EntityByKind[K][] } = Object.fromEntries(
  ENTITY_KINDS.map((kind) => [
    kind,
    (FIXTURES[kind] as Entity[]).filter((e) => e.visibility === "public"),
  ]),
) as { [K in EntityKind]: EntityByKind[K][] };

const BY_ID = new Map<string, Entity>(
  ALL_ENTITIES.filter((e) => e.visibility === "public").map((e) => [e.id, e]),
);

function sameRef(a: EntityRef, b: EntityRef): boolean {
  return a.kind === b.kind && a.id === b.id;
}

function normalize(text: string): string {
  return text.normalize("NFKD").toLowerCase().trim();
}


export interface ListOptions {
  q?: string;
  locale?: Locale;
  category?: string;
  sort?: "default" | "name";
  limit?: number;
  offset?: number;
}

export interface CalendarData {
  seasons: { season: Season; start: string; end: string }[];
  market: {
    start: string;
    end: string;
    groups: { crops: Localized[]; value?: number }[];
  }[];
}

export interface NewsKeyDate {
  label: Localized;
  start: string;
  end?: string;
}

export interface NewsReward {
  entityId?: string;
  text?: Localized;
  amount?: number | string;
}

export interface NewsItem {
  id: string;
  slug: string;
  date: string;
  category: "news" | "event" | "notice" | "guide";
  title: Localized;
  summary: Localized;
  officialTitle: string;
  sourceUrl: string;
  tags: string[];
  publishedAt?: string;
  publishedUtc?: string;
  updatedAt?: string;
  curated?: boolean;
  image: string | null;
  hasBody: boolean;
  bodyLocales: Locale[];
  take: Localized | null;
  keyDates: NewsKeyDate[];
  rewards: NewsReward[];
  related: string[];
}

export interface NewsDetail extends NewsItem {
  body: { locale: Locale; html: string } | null;
}

export function normalizeNewsItem(raw: Partial<NewsItem> & { id: string; date: string }): NewsItem {
  const published =
    raw.publishedUtc ??
    (raw.publishedAt && Number.isFinite(Date.parse(`${raw.publishedAt}Z`))
      ? new Date(`${raw.publishedAt}Z`).toISOString().replace(".000", "")
      : `${raw.date}T00:00:00Z`);
  return {
    category: "news",
    title: {},
    summary: {},
    officialTitle: "",
    sourceUrl: "",
    tags: [],
    ...raw,
    slug: raw.slug || raw.id,
    image: raw.image ?? null,
    hasBody: raw.hasBody ?? false,
    bodyLocales: raw.bodyLocales ?? [],
    take: raw.take && Object.keys(raw.take).length > 0 ? raw.take : null,
    keyDates: raw.keyDates ?? [],
    rewards: raw.rewards ?? [],
    related: raw.related ?? [],
    publishedUtc: published,
    updatedAt: raw.updatedAt ?? published,
  };
}

export async function getNews(): Promise<NewsItem[]> {
  if (!remote()) return [];
  const raw = (await backendGet<(Partial<NewsItem> & { id: string; date: string })[]>("/api/news")) ?? [];
  const items = raw.map(normalizeNewsItem);
  const stamp = (item: NewsItem) => item.publishedAt ?? item.date;
  return [...items].sort((a, b) => stamp(b).localeCompare(stamp(a)));
}

export function distinctNews(items: NewsItem[]): NewsItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = (item.title.eng ?? item.officialTitle).trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function newsHref(slug: string): string {
  return `/news/${slug}`;
}

export async function getNewsItem(ref: string): Promise<NewsItem | null> {
  const all = await getNews();
  return (
    all.find((item) => item.slug === ref) ?? all.find((item) => item.id === ref) ?? null
  );
}

export async function getNewsDetail(ref: string, locale: Locale): Promise<NewsDetail | null> {
  if (!remote()) return null;
  const detail = await backendGet<NewsDetail>(`/api/news/${encodeURIComponent(ref)}?lang=${locale}`);
  if (detail) return { ...normalizeNewsItem(detail), body: detail.body ?? null };
  const listed = await getNewsItem(ref);
  return listed ? { ...listed, body: null } : null;
}

export async function getEntitiesByIds(ids: readonly string[]): Promise<Entity[]> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return [];
  if (!remote()) return wanted.flatMap((id) => BY_ID.get(id) ?? []);
  const found = await withDerivedFields(
    (await backendGet<Entity[]>(`/api/entities?ids=${wanted.map(encodeURIComponent).join(",")}`)) ?? [],
  );
  const byId = new Map(found.map((entity) => [entity.id, entity]));
  return wanted.flatMap((id) => byId.get(id) ?? []);
}

export interface OfficialPost {
  id: string;
  url: string;
  publishedAt: string;
  title: string;
  excerpt: string;
  hasMedia: boolean;
}

export async function getOfficialPosts(limit = 12): Promise<OfficialPost[]> {
  if (!remote()) return [];
  return (await backendGet<OfficialPost[]>(`/api/official-posts?limit=${limit}`)) ?? [];
}

export async function getCalendar(): Promise<CalendarData | null> {
  if (!remote()) return null;
  return backendGet<CalendarData>("/api/datasets/calendar");
}

export async function listEntitiesFor<K extends EntityKind>(
  kind: K,
  locale: Locale,
): Promise<EntityByKind[K][]> {
  if (!remote()) return listEntities(kind);
  const path = `/api/${kind}${buildQuery({ langs: locale })}`;
  return withDerivedFields((await backendGetShared<EntityByKind[K][]>(path)) ?? []);
}

export async function backendReachable(): Promise<boolean> {
  if (!remote()) return true;
  try {
    const response = await fetch(`${backendUrl()}/api/health`, {
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(1500),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function listEntities<K extends EntityKind>(
  kind: K,
  opts: ListOptions = {},
): Promise<EntityByKind[K][]> {
  const locale = opts.locale ?? DEFAULT_LOCALE;
  if (remote()) {
    const path = `/api/${kind}${buildQuery({
      q: opts.q?.trim() || undefined,
      locale: opts.locale,
      category: opts.category,
      sort: opts.sort === "name" ? "name" : undefined,
      limit: opts.limit,
      offset: opts.offset || undefined,
    })}`;
    return withDerivedFields((await backendGet<EntityByKind[K][]>(path)) ?? []);
  }
  let rows: Entity[] = PUBLIC[kind];
  if (opts.category) {
    rows = rows.filter((e) => "category" in e && e.category === opts.category);
  }
  if (opts.q?.trim()) {
    const q = normalize(opts.q);
    rows = rows.filter(
      (e) =>
        normalize(localize(e.name, locale)).includes(q) ||
        normalize(localize(e.name, DEFAULT_LOCALE)).includes(q),
    );
  }
  if (opts.sort === "name") {
    rows = [...rows].sort((a, b) =>
      localize(a.name, locale).localeCompare(localize(b.name, locale), undefined, {
        sensitivity: "base",
      }),
    );
  }
  const start = opts.offset ?? 0;
  const end = opts.limit === undefined ? undefined : start + opts.limit;
  return rows.slice(start, end) as EntityByKind[K][];
}

export async function getEntity<K extends EntityKind>(
  kind: K,
  slug: string,
): Promise<EntityByKind[K] | null> {
  if (remote()) {
    const found = await backendGet<EntityByKind[K]>(`/api/${kind}/${encodeURIComponent(slug)}`);
    return found ? (await withDerivedFields([found]))[0] : null;
  }
  const found = (PUBLIC[kind] as Entity[]).find((e) => e.slug === slug);
  return (found as EntityByKind[K] | undefined) ?? null;
}

export interface Siblings {
  prev: Entity | null;
  next: Entity | null;
}

export async function getSiblings(entity: Entity): Promise<Siblings> {
  if (remote()) {
    const found = await backendGet<{ prev: Entity | null; next: Entity | null }>(
      `/api/${entity.kind}/${encodeURIComponent(entity.id)}/siblings`,
    );
    const present = [found?.prev, found?.next].flatMap((other) => (other ? [other] : []));
    const derived = new Map((await withDerivedFields(present)).map((other) => [other.id, other]));
    return {
      prev: found?.prev ? (derived.get(found.prev.id) ?? null) : null,
      next: found?.next ? (derived.get(found.next.id) ?? null) : null,
    };
  }
  const segment = entitySegment(entity);
  const all = (PUBLIC[entity.kind] as Entity[]).filter((other) => inSegment(segment, other));
  const index = all.findIndex((other) => other.id === entity.id);
  if (index < 0) return { prev: null, next: null };
  return { prev: all[index - 1] ?? null, next: all[index + 1] ?? null };
}

export async function listGallery(opts: ListOptions = {}): Promise<GalleryEntity[]> {
  const { limit, offset, ...rest } = opts;
  const groups = await Promise.all(GALLERY_KINDS.map((kind) => listEntities(kind, rest)));
  const rows: GalleryEntity[] = groups.flat();
  const start = offset ?? 0;
  return rows.slice(start, limit === undefined ? undefined : start + limit);
}

export async function getGalleryEntity(slug: string): Promise<GalleryEntity | null> {
  for (const kind of GALLERY_KINDS) {
    const found = await getEntity(kind, slug);
    if (found) return found;
  }
  return null;
}

export type DetailSegment = RouteSegment | "guides" | "news" | "wiki";

export async function hasEntityPage(segment: DetailSegment, slug: string): Promise<boolean> {
  if (remote()) return (await getSlugIndex()).sets[segment]?.has(slug) ?? false;
  if (segment === "guides" || segment === "news" || segment === "wiki") return false;
  return SEGMENT_KINDS[segment].some((kind) =>
    (PUBLIC[kind] as Entity[]).some((e) => e.slug === slug),
  );
}

const PAGE_CHECK_MS = 30_000;
const PAGE_CHECK_MAX = 500;
const pageChecks = new Map<string, { at: number; found: boolean }>();

async function pageExists(path: string): Promise<boolean> {
  const held = pageChecks.get(path);
  if (held && Date.now() - held.at < PAGE_CHECK_MS) return held.found;
  const found = (await backendGetFresh(path)) !== null;
  if (pageChecks.size >= PAGE_CHECK_MAX) pageChecks.clear();
  pageChecks.set(path, { at: Date.now(), found });
  return found;
}

export async function hasBlueprintPage(id: string): Promise<boolean> {
  if (!remote() || !isBlueprintId(id)) return false;
  return pageExists(`/api/editor/blueprints/${id.toLowerCase()}`);
}

export async function hasCollectionPage(id: string): Promise<boolean> {
  if (!remote() || !isBlueprintId(id)) return false;
  return pageExists(`/api/editor/blueprints/collections/${id.toLowerCase()}`);
}

export async function hasCreatorPage(handle: string): Promise<boolean> {
  if (!remote() || !isHandle(handle.toLowerCase())) return false;
  return pageExists(`/api/editor/blueprints/creators/${handle.toLowerCase()}`);
}

export type SectionCounts = Partial<Record<RouteSegment, number>>;

export async function sectionCounts(): Promise<SectionCounts> {
  if (remote()) {
    const index = await backendGetShared<SlugIndex>("/api/slugs");
    return Object.fromEntries(
      ROUTE_SEGMENTS.flatMap((segment) => {
        const slugs = index?.slugs?.[segment];
        return Array.isArray(slugs) ? [[segment, slugs.length]] : [];
      }),
    );
  }
  return Object.fromEntries(
    ROUTE_SEGMENTS.map((segment) => [
      segment,
      SEGMENT_KINDS[segment].reduce((sum, kind) => sum + PUBLIC[kind].length, 0),
    ]),
  );
}

export async function movedEntitySlug(segment: DetailSegment, slug: string): Promise<string | null> {
  if (!remote()) return null;
  return (await getSlugIndex()).data.redirects[segment]?.[slug] ?? null;
}

const NAME_LOOKUP_TTL_MS = 600_000;
const NAME_LOOKUP_RETRY_MS = 15_000;
const NAME_LOOKUP_WAIT_MS = 2_000;
let nameLookup: { at: number; value: NameLookup } | null = null;
let nameLookupLoading: Promise<void> | null = null;
let nameLookupFailedAt = 0;

async function fetchNameRows(): Promise<NameRow[] | null> {
  if (!remote()) {
    return ENTITY_KINDS.flatMap((kind) =>
      (PUBLIC[kind] as Entity[]).map((entity): NameRow => [kind, entity.slug, entity.name]),
    );
  }
  const response = await fetch(`${backendUrl()}/api/name-index`, {
    cache: "no-store",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(NAME_LOOKUP_WAIT_MS),
  });
  if (!response.ok) return null;
  const rows: unknown = await response.json();
  return Array.isArray(rows) ? (rows as NameRow[]) : null;
}

export async function getNameLookup(): Promise<NameLookup | null> {
  const fresh = nameLookup !== null && Date.now() - nameLookup.at < NAME_LOOKUP_TTL_MS;
  if (fresh || Date.now() - nameLookupFailedAt < NAME_LOOKUP_RETRY_MS) return nameLookup?.value ?? null;
  nameLookupLoading ??= fetchNameRows()
    .then((rows) => {
      if (rows) nameLookup = { at: Date.now(), value: buildLookup(rows) };
      else nameLookupFailedAt = Date.now();
    })
    .catch(() => {
      nameLookupFailedAt = Date.now();
    })
    .finally(() => {
      nameLookupLoading = null;
    });
  await nameLookupLoading;
  return nameLookup?.value ?? null;
}

export async function hasCommunitySection(slug: string): Promise<boolean> {
  if (!remote()) return false;
  return sectionSlugsIn((await getSlugIndex()).data.slugs.wiki ?? []).includes(slug);
}


const MISSING_NAMES: Readonly<Record<string, Localized>> = {
  "planetoid.starsea": { jpn: "星の海のスターランド" },
};

async function withCompleteSets<T extends Entity>(list: T[]): Promise<T[]> {
  if (!list.some((entity) => entity.kind === "furniture-set")) return list;
  const table = await getDataTable("furniture-sets");
  return list.map((entity) =>
    entity.kind === "furniture-set"
      ? { ...entity, pieces: completeSetPieces(entity.pieces, table, entity.name.eng) }
      : entity,
  );
}

async function withDerivedFields<T extends Entity>(source: T[]): Promise<T[]> {
  const list = await relabelRecipes(await withCompleteSets(source));
  if (!list.some((entity) => entity.kind === "islet" || entity.id in MISSING_NAMES)) return list;
  const pictures = list.some((entity) => entity.kind === "islet")
    ? isletPictures(await getDataTable("islets"), VOYAGE_ART_URL)
    : new Map<string, string>();
  return list.map((entity) => {
    if (entity.id in MISSING_NAMES) return { ...entity, name: { ...MISSING_NAMES[entity.id], ...entity.name } };
    if (entity.kind !== "islet") return entity;
    const picture = entity.icon ? undefined : pictures.get(isletKey(entity.name.eng));
    const name =
      entity.type === "encounter"
        ? Object.fromEntries(
            Object.entries(entity.name).map(([locale, text]) => [locale, text && withoutEncounterPrefix(text)]),
          )
        : entity.name;
    return { ...entity, name, ...(picture ? { icon: picture } : {}) };
  });
}

export async function resolveRef<K extends EntityKind>(
  ref: EntityRef<K>,
): Promise<EntityByKind[K] | null> {
  if (remote()) return (await resolveRefs([ref]))[0] ?? null;
  const found = BY_ID.get(ref.id);
  return found && found.kind === ref.kind ? (found as EntityByKind[K]) : null;
}

export async function resolveRefs<K extends EntityKind>(
  refs: readonly EntityRef<K>[],
): Promise<EntityByKind[K][]> {
  if (remote()) {
    if (refs.length === 0) return [];
    const ids = refs.map((ref) => encodeURIComponent(ref.id)).join(",");
    const found = await withDerivedFields((await backendGet<Entity[]>(`/api/entities?ids=${ids}`)) ?? []);
    const byId = new Map(found.map((entity) => [entity.id, entity]));
    return refs.flatMap((ref) => {
      const entity = byId.get(ref.id);
      return entity && entity.kind === ref.kind ? [entity as EntityByKind[K]] : [];
    });
  }
  const resolved = await Promise.all(refs.map((ref) => resolveRef(ref)));
  return resolved.filter((e): e is Awaited<EntityByKind[K]> => e !== null);
}

export async function resolveRefsInOrder(refs: readonly EntityRef[]): Promise<(Entity | null)[]> {
  const byId = new Map((await resolveRefs(refs)).map((entity) => [entity.id, entity]));
  return refs.map((ref) => byId.get(ref.id) ?? null);
}

export async function hrefForRef(ref: EntityRef): Promise<string | null> {
  const entity = await resolveRef(ref);
  return entity ? entityHref(entity) : null;
}

export function refOf<K extends EntityKind>(entity: { kind: K; id: string }): EntityRef<K> {
  return { kind: entity.kind, id: entity.id };
}


export const BACKLINK_RELATIONS = [
  "lovedBy",
  "likedBy",
  "usedIn",
  "craftedFrom",
  "spawnsHere",
  "foundHere",
  "runs",
  "acceptedAt",
  "spentOn",
  "featuredIn",
  "partOf",
  "containedIn",
  "onIslets",
  "encounterAt",
  "worksWith",
  "cookedWith",
] as const;
export type BacklinkRelation = (typeof BACKLINK_RELATIONS)[number];

export interface BacklinkGroup {
  relation: BacklinkRelation;
  entities: Entity[];
}

export async function getBacklinks(ref: EntityRef): Promise<BacklinkGroup[]> {
  if (remote()) {
    const path = `/api/${ref.kind}/${encodeURIComponent(ref.id)}/backlinks`;
    const groups = (await backendGet<BacklinkGroup[]>(path)) ?? [];
    return Promise.all(
      groups.map(async (group) => ({ ...group, entities: await withDerivedFields(group.entities) })),
    );
  }
  const has = (refs: readonly EntityRef[]) => refs.some((r) => sameRef(r, ref));
  const found: Record<BacklinkRelation, Entity[]> = {
    lovedBy: PUBLIC.neighbor.filter((n) => has(n.lovedGifts)),
    likedBy: PUBLIC.neighbor.filter((n) => has(n.likedGifts)),
    usedIn: PUBLIC.recipe.filter((r) => has(r.materials.map((m) => m.item))),
    craftedFrom: PUBLIC.recipe.filter((r) => r.output && sameRef(r.output, ref)),
    spawnsHere: PUBLIC.critter.filter((c) => c.spawn.some((rule) => has(rule.biomes))),
    foundHere: PUBLIC.forage.filter((f) => has(f.locations)),
    runs: PUBLIC.shop.filter((shop) => shop.keeper && sameRef(shop.keeper, ref)),
    acceptedAt: PUBLIC.shop.filter((shop) => has(shop.currencies)),
    spentOn: PUBLIC.banner.filter((banner) => has(banner.currencies)),
    featuredIn: PUBLIC.banner.filter((banner) => has(banner.featured)),
    partOf: [...PUBLIC["furniture-set"], ...PUBLIC["outfit-set"]].filter((set) => has(set.pieces)),
    containedIn: PUBLIC.item.filter((item) => has(item.contents.map((held) => held.item))),
    onIslets: PUBLIC.islet.filter((islet) => has(islet.creatures) || has(islet.specialties)),
    encounterAt: PUBLIC.islet.filter((islet) => islet.neighbor && sameRef(islet.neighbor, ref)),
    worksWith: PUBLIC.neighbor.filter((neighbor) => neighbor.partner && sameRef(neighbor.partner, ref)),
    cookedWith: [...PUBLIC.critter, ...PUBLIC.crop, ...PUBLIC.forage, ...PUBLIC.item].filter((entity) =>
      has(entity.cooksInto ?? []),
    ),
  };
  return BACKLINK_RELATIONS.map((relation) => ({
    relation,
    entities: found[relation],
  })).filter((group) => group.entities.length > 0);
}


export interface SiteChange {
  date: string;
  title: Localized;
  href?: string;
}

export async function listSiteChanges(): Promise<SiteChange[]> {
  if (!remote()) return [];
  const changes = await backendGet<SiteChange[]>("/api/datasets/site-changes");
  return Array.isArray(changes) ? changes : [];
}

export interface SearchResult {
  ref: EntityRef;
  id: string;
  kind: EntityKind;
  slug: string;
  name: string;
  description: string;
  href: string;
  catalogNo: number;
  matchedBy?: "id" | "catalog";
  art: ArtSource;
  category?: string;
  icon?: string;
  drops?: string[];
  from?: string[];
  fromKinds?: number;
}

export interface SearchGroup {
  kind: EntityKind;
  results: SearchResult[];
}

export interface DataHit {
  key: string;
  href: string;
  name: string;
  description: string;
}

export interface SearchResponse {
  query: string;
  locale: Locale;
  total: number;
  groups: SearchGroup[];
  data?: DataHit[];
}

export async function searchData(query: string, locale: Locale): Promise<DataHit[]> {
  if (!remote() || !query.trim()) return [];
  const path = `/api/search${buildQuery({ q: query.trim(), lang: locale, limit: 1 })}`;
  return (await backendGetFresh<SearchResponse>(path))?.data ?? [];
}

export interface SearchOptions {
  perGroup?: number;
}

function score(entity: Entity, q: string, locale: Locale): number {
  const names = [localize(entity.name, locale), localize(entity.name, DEFAULT_LOCALE)].map(
    normalize,
  );
  if (names.some((n) => n === q)) return 100;
  if (names.some((n) => n.startsWith(q))) return 80;
  if (names.some((n) => n.split(/\s+/).some((word) => word.startsWith(q)))) return 60;
  if (names.some((n) => n.includes(q))) return 40;
  const spaceless = [...q].some((char) => char.codePointAt(0)! > 0x24f);
  if (spaceless ? q.length >= 2 : q.length >= 3) {
    const description = normalize(localize(entity.description, locale));
    const hit = spaceless
      ? description.includes(q)
      : description.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(q));
    if (hit) return 10;
  }
  return 0;
}

async function searchResultHref(result: SearchResult): Promise<string> {
  const item = result.kind === "recipe" ? inspoCardItemSlug(result.slug) : null;
  if (item && (await hasEntityPage("furniture", item))) return inspoCardPath(result.slug)!;
  return currentPath(result.href);
}

export async function search(
  query: string,
  locale: Locale = DEFAULT_LOCALE,
  opts: SearchOptions = {},
): Promise<SearchGroup[]> {
  const q = normalize(query);
  if (!q) return [];
  const perGroup = opts.perGroup ?? 5;
  if (remote()) {
    const path = `/api/search${buildQuery({ q: query.trim(), lang: locale, limit: perGroup })}`;
    const found = (await backendGetFresh<SearchResponse>(path))?.groups ?? [];
    return Promise.all(
      found.map(async (group) => ({
        ...group,
        results: await Promise.all(
          group.results.map(async (result) => ({ ...result, href: await searchResultHref(result) })),
        ),
      })),
    );
  }
  const groups: (SearchGroup & { best: number })[] = [];
  for (const kind of ENTITY_KINDS) {
    const hits = (PUBLIC[kind] as Entity[])
      .map((entity) => ({ entity, points: score(entity, q, locale) }))
      .filter((hit) => hit.points > 0)
      .sort((a, b) => b.points - a.points)
      .slice(0, perGroup);
    const results = hits.map(({ entity }): SearchResult => ({
        ref: refOf(entity),
        id: entity.id,
        kind: entity.kind,
        slug: entity.slug,
        name: localize(entity.name, locale),
        description: localize(entity.description, locale),
        href: entityHref(entity, (item) => PUBLIC.furniture.some((each) => each.slug === item)),
        catalogNo: entity.catalogNo,
        art: artSource(entity),
        ...("category" in entity ? { category: entity.category } : {}),
        ...(entity.icon ? { icon: entity.icon } : {}),
      }));
    if (results.length > 0) groups.push({ kind, results, best: hits[0].points });
  }
  return groups
    .sort((a, b) => b.best - a.best)
    .map(({ kind, results }) => ({ kind, results }));
}


export interface UpdateWithEntity extends UpdateEntry {
  target: Entity;
}

export async function listUpdates(opts: { limit?: number } = {}): Promise<UpdateWithEntity[]> {
  if (remote()) {
    const path = `/api/updates${buildQuery({ limit: opts.limit })}`;
    return (await backendGet<UpdateWithEntity[]>(path)) ?? [];
  }
  const rows: UpdateWithEntity[] = [];
  for (const update of UPDATE_FIXTURES) {
    const target = BY_ID.get(update.entity.id);
    if (target) rows.push({ ...update, target });
  }
  rows.sort((a, b) => b.date.localeCompare(a.date));
  return opts.limit === undefined ? rows : rows.slice(0, opts.limit);
}


export const GUIDE_CATEGORIES = [
  "basics",
  "collecting",
  "money",
  "neighbors",
  "decorating",
  "events",
  "other",
] as const;
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number];

export interface Guide {
  id: string;
  slug: string;
  kind: "guide";
  name: Localized;
  description: Localized;
  notes?: Localized;
  category: { value: GuideCategory | null };
  createdAt: string;
  updatedAt: string;
  contentUpdatedAt?: string;
  authors: string[];
}

export async function listGuides(): Promise<Guide[]> {
  if (!remote()) return [];
  const guides = (await backendGet<Guide[]>("/api/guide")) ?? [];
  return [...guides].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getGuide(slug: string): Promise<Guide | null> {
  if (!remote()) return null;
  return backendGet<Guide>(`/api/guide/${encodeURIComponent(slug)}`);
}


export interface CommunityPage {
  id: string;
  slug: string;
  kind: "page";
  name: Localized;
  description: Localized;
  notes?: Localized;
  section: string;
  sectionSlug: string;
  createdAt: string;
  updatedAt: string;
  authors: string[];
}

export async function listCommunitySections(
  opts: { fresh?: boolean } = {},
): Promise<CommunitySection[]> {
  if (!remote()) return [];
  const get = opts.fresh ? backendGetFresh : backendGetShared;
  try {
    return readCommunitySections(await get("/api/community-sections"));
  } catch {
    return [];
  }
}

export async function listCommunityPages(section: string): Promise<CommunityPage[]> {
  if (!remote()) return [];
  const path = `/api/page${buildQuery({ section })}`;
  const pages = (await backendGet<CommunityPage[]>(path)) ?? [];
  return [...pages].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getCommunityPage(section: string, slug: string): Promise<CommunityPage | null> {
  if (!remote()) return null;
  const page = await backendGet<CommunityPage>(`/api/page/${encodeURIComponent(slug)}`);
  return page && page.sectionSlug === section ? page : null;
}
