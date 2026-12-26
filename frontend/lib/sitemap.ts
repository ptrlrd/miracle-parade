import { isLocale, LOCALES, type Locale } from "@/i18n/locales";
import { backendGetShared, backendUrl, type SlugIndex } from "@/lib/backend";
import {
  COMMUNITY_ROOT,
  communityPageHref,
  communitySectionHref,
  sectionSlugsIn,
} from "@/lib/community";
import { entityPath } from "@/lib/entity-links";
import { isInspoCard } from "@/lib/inspo";
import { codeListChangedAt, newerDate, REDEEM_GUIDE_SLUG, REDEEM_TABLE } from "@/lib/redeem-codes";
import { hasOurTake, INDEXED_LOCALES, isIndexedLocale, isIndexedPath } from "@/lib/index-policy";
import { localePath } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { systemPaths } from "@/lib/systems";
import { today } from "@/lib/today";
import type { DataTable } from "@/lib/data-tables";

export const URLS_PER_FILE = 40_000;

export const STATIC_PATHS = [
  "/",
  "/neighbors",
  "/npcs",
  "/memos",
  "/gallery",
  "/gallery/trivia",
  "/furniture",
  "/clothing",
  "/recipes",
  "/recipes/by-chef-level",
  "/starsea",
  "/currencies",
  "/beat-boogie",
  "/shops",
  "/market",
  "/starsea-call",
  "/furniture-sets",
  "/outfit-sets",
  "/items",
  "/islets",
  "/calendar",
  "/news",
  ...systemPaths(),
  "/greennote",
  "/guides",
  COMMUNITY_ROOT,
  "/tools",
  "/dailies",
  "/tools/catch-now",
  "/tools/flower-breeding",
  "/tools/gifts",
  "/tools/starsea-voyage",
  "/tools/neighbor-planner",
  "/tools/outfit-studio",
  "/tools/house-planner",
  "/tools/item-finder",
  "/tools/crafting-calculator",
  "/tools/friend-board",
  "/tools/passport",
  "/minicorner",
  "/minicorner/outfits",
  "/tools/code-board",
  "/tools/catch-records",
  "/tools/discord-bot",
  "/tools/luca-arbor-planner",
  "/achievements",
  "/redeemable-codes",
  "/vignettes",
  "/about",
];

export function detailPaths(slugs: SlugIndex["slugs"]): string[] {
  const paths: string[] = [];
  for (const [segment, all] of Object.entries(slugs)) {
    const listed =
      segment === "recipes" ? all.filter((slug) => !isInspoCard({ kind: "recipe", slug })) : all;
    if (`/${segment}` === COMMUNITY_ROOT) {
      for (const section of sectionSlugsIn(listed)) paths.push(communitySectionHref(section));
    }
    for (const slug of listed) {
      if (segment === "guides" && slug === REDEEM_GUIDE_SLUG) continue;
      paths.push(`/${segment}/${slug.split("/").map(encodeURIComponent).join("/")}`);
    }
  }
  return paths;
}

export interface SitemapEntry {
  path: string;
  lastmod?: string;
}

const FULL_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}/;

export function lastmodValue(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const value = FULL_TIMESTAMP.test(raw) ? raw : DATE_PREFIX.exec(raw)?.[0];
  if (!value || !Number.isFinite(Date.parse(value))) return undefined;
  const day = value.slice(0, 10);
  return new Date(`${day}T00:00:00Z`).toISOString().startsWith(day) ? value : undefined;
}

export function withLastmod(
  paths: string[],
  modified: Map<string, string | undefined>,
): SitemapEntry[] {
  return paths.map((path) => {
    const lastmod = lastmodValue(modified.get(path));
    return lastmod ? { path, lastmod } : { path };
  });
}

interface Stamped {
  slug: string;
  updatedAt?: string;
  contentUpdatedAt?: string;
}

export const TIMESTAMP_SOURCE_TIMEOUT_MS = 3000;

async function promptly<T>(path: string): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMESTAMP_SOURCE_TIMEOUT_MS);
  });
  try {
    return await Promise.race([backendGetShared<T>(path), timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function timestampSource<T>(path: string): Promise<T[]> {
  const found = await promptly<T[]>(path);
  return Array.isArray(found) ? found : [];
}

async function codesTable(): Promise<DataTable | null> {
  const table = await promptly<DataTable>(`/api/datasets/${REDEEM_TABLE}`);
  return Array.isArray(table?.sections) ? table : null;
}

export async function modifiedTimes(): Promise<Map<string, string | undefined>> {
  const [guides, pages, news, codes, day] = await Promise.all([
    timestampSource<Stamped>("/api/guide"),
    timestampSource<Stamped & { sectionSlug: string }>("/api/page"),
    timestampSource<Stamped>("/api/news"),
    codesTable(),
    today(),
  ]);
  const modified = new Map<string, string | undefined>();
  const codesChanged = codeListChangedAt(codes, day);
  for (const guide of guides) {
    const written = guide.contentUpdatedAt;
    modified.set(
      entityPath({ kind: "guide", slug: guide.slug }),
      guide.slug === REDEEM_GUIDE_SLUG && written && codesChanged ? newerDate(written, codesChanged) : written,
    );
  }
  for (const post of news) {
    modified.set(`/news/${encodeURIComponent(post.slug)}`, post.updatedAt);
  }
  for (const page of pages) {
    modified.set(communityPageHref(page.sectionSlug, page.slug), page.contentUpdatedAt);
  }
  return modified;
}

export async function sitemapEntries(): Promise<SitemapEntry[]> {
  const paths = await sitemapPaths();
  if (!backendUrl()) return paths.map((path) => ({ path }));
  return withLastmod(paths, await modifiedTimes());
}

export async function sitemapPaths(): Promise<string[]> {
  const paths = [...STATIC_PATHS];
  if (!backendUrl()) return paths;
  const index = await backendGetShared<SlugIndex>("/api/slugs");
  const news = await timestampSource<{ slug: string; take?: Record<string, string> }>("/api/news");
  const withTake = new Set(news.filter(hasOurTake).map((post) => post.slug));
  paths.push(
    ...detailPaths(index?.slugs ?? {})
      .filter(isIndexedPath)
      .filter(
        (path) => !path.startsWith("/news/") || withTake.has(decodeURIComponent(path.slice("/news/".length))),
      ),
  );
  return paths;
}

export function sitemapFiles(
  pathCount: number,
  locales: readonly Locale[] = INDEXED_LOCALES,
): string[] {
  const parts = Math.max(1, Math.ceil(pathCount / URLS_PER_FILE));
  return locales.flatMap((locale) =>
    Array.from({ length: parts }, (_, part) => `${locale}-${part + 1}.xml`),
  );
}

export function parseSitemapFile(
  file: string,
  allLocales = false,
): { locale: Locale; part: number } | null {
  const match = /^([a-z]{3})-([1-9]\d{0,3})\.xml$/.exec(file);
  if (!match || !isLocale(match[1]) || !(allLocales || isIndexedLocale(match[1]))) return null;
  return { locale: match[1], part: Number(match[2]) };
}

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function sitemapIndexXml(pathCount: number, allLocales = false): string {
  const directory = allLocales ? "sitemaps-all" : "sitemaps";
  const entries = sitemapFiles(pathCount, allLocales ? LOCALES : INDEXED_LOCALES)
    .map((file) => `<sitemap><loc>${SITE_URL}/${directory}/${file}</loc></sitemap>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</sitemapindex>\n`;
}

export function sitemapXml(
  all: SitemapEntry[],
  locale: Locale,
  part: number,
  perFile = URLS_PER_FILE,
): string | null {
  const start = (part - 1) * perFile;
  const chunk = all.slice(start, start + perFile);
  if (chunk.length === 0) return null;
  const body = chunk
    .map(({ path, lastmod }) => {
      const loc = `<loc>${escapeXml(`${SITE_URL}${localePath(path, locale)}`)}</loc>`;
      return `<url>${loc}${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function mainSitemapXml(entries: SitemapEntry[], limit = URLS_PER_FILE): string {
  if (entries.length > limit) return sitemapIndexXml(entries.length);
  return sitemapXml(entries, "eng", 1) ?? sitemapIndexXml(entries.length);
}

export const SITEMAP_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=3600, s-maxage=3600",
};
