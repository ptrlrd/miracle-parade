import { isLocale, LOCALES, type Locale } from "@/i18n/locales";
import { backendGetShared, backendUrl, type SlugIndex } from "@/lib/backend";
import {
  COMMUNITY_ROOT,
  communityPageHref,
  communitySectionHref,
  sectionSlugsIn,
} from "@/lib/community";
import { INDEXED_LOCALES, isIndexedLocale, isIndexedPath } from "@/lib/index-policy";
import { localePath } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { systemPaths } from "@/lib/systems";

export const URLS_PER_FILE = 40_000;

export const STATIC_PATHS = [
  "/",
  "/neighbors",
  "/npcs",
  "/gallery",
  "/furniture",
  "/clothing",
  "/recipes",
  "/recipes/by-chef-level",
  "/starsea",
  "/currencies",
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
  "/data",
  "/images",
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
  "/tools/profit-calculator",
  "/tools/crafting-calculator",
  "/tools/friend-board",
  "/tools/passport",
  "/minicorner",
  "/minicorner/outfits",
  "/tools/code-board",
  "/tools/trade-board",
  "/tools/questions",
  "/tools/catch-records",
  "/tools/discord-bot",
  "/developers/icons",
  "/tools/starsea-call-tracker",
  "/tools/luca-arbor-planner",
  "/tools/recipe-finder",
  "/changelog",
  "/about",
  "/developers",
  "/privacy",
];

export function detailPaths(slugs: SlugIndex["slugs"]): string[] {
  const paths: string[] = [];
  for (const [segment, listed] of Object.entries(slugs)) {
    if (`/${segment}` === COMMUNITY_ROOT) {
      for (const section of sectionSlugsIn(listed)) paths.push(communitySectionHref(section));
    }
    for (const slug of listed) {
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
  if (FULL_TIMESTAMP.test(raw)) return raw;
  return DATE_PREFIX.exec(raw)?.[0];
}

export function withLastmod(paths: string[], modified: Map<string, string | undefined>): SitemapEntry[] {
  return paths.map((path) => {
    const lastmod = lastmodValue(modified.get(path));
    return lastmod ? { path, lastmod } : { path };
  });
}

interface Stamped {
  slug: string;
  updatedAt?: string;
}

export async function modifiedTimes(): Promise<Map<string, string | undefined>> {
  const [guides, pages, news, tables] = await Promise.all([
    backendGetShared<Stamped[]>("/api/guide"),
    backendGetShared<(Stamped & { sectionSlug: string })[]>("/api/page"),
    backendGetShared<{ id: string; publishedAt?: string; date?: string }[]>("/api/datasets/news"),
    backendGetShared<{ key: string; updatedAt?: string }[]>("/api/datasets"),
  ]);
  const modified = new Map<string, string | undefined>();
  for (const guide of guides ?? []) {
    modified.set(`/guides/${encodeURIComponent(guide.slug)}`, guide.updatedAt);
  }
  for (const page of pages ?? []) {
    modified.set(communityPageHref(page.sectionSlug, page.slug), page.updatedAt);
  }
  for (const item of news ?? []) {
    modified.set(`/news/${encodeURIComponent(item.id)}`, item.publishedAt ?? item.date);
  }
  for (const table of tables ?? []) modified.set(`/data/${table.key}`, table.updatedAt);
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
  paths.push(...detailPaths(index?.slugs ?? {}).filter(isIndexedPath));
  const tables = await backendGetShared<{ key: string }[]>("/api/datasets");
  for (const table of tables ?? []) paths.push(`/data/${table.key}`);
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

export function sitemapXml(all: SitemapEntry[], locale: Locale, part: number): string | null {
  const start = (part - 1) * URLS_PER_FILE;
  const chunk = all.slice(start, start + URLS_PER_FILE);
  if (chunk.length === 0) return null;
  const body = chunk
    .map(({ path, lastmod }) => {
      const loc = `<loc>${escapeXml(`${SITE_URL}${localePath(path, locale)}`)}</loc>`;
      return `<url>${loc}${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export const SITEMAP_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=3600, s-maxage=3600",
};
