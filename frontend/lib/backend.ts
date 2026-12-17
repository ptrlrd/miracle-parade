import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { BUILDING } from "@/lib/site";

export function backendUrl(): string {
  return (process.env.MP_API_URL ?? "").replace(/\/+$/, "");
}

export const BACKEND_TAG = "game-data";

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  const response = await fetch(`${backendUrl()}${path}`, {
    ...init,
    headers: { accept: "application/json" },
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Backend GET ${path} answered ${response.status}`);
  }
  return (await response.json()) as T;
}

type LocaleSource = () => Promise<string | null>;

let localeSource: LocaleSource | null = null;

export function setPageLocaleSource(source: LocaleSource): void {
  localeSource = source;
}

async function pageLocale(): Promise<string | null> {
  return localeSource ? localeSource() : null;
}

function inLanguage(path: string, locale: string | null): string {
  if (!locale || /[?&]langs=/.test(path)) return path;
  return `${path}${path.includes("?") ? "&" : "?"}langs=${locale}`;
}

async function refreshSoon(): Promise<null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(BACKEND_TAG);
  return null;
}

async function leaveForTheServer(): Promise<void> {
  await refreshSoon();
  await connection();
}

const NEWS_PATH = /^\/api\/(datasets\/news|official-posts)/;

export async function backendGet<T>(path: string): Promise<T | null> {
  if (BUILDING) await leaveForTheServer();
  const localized = inLanguage(path, await pageLocale());
  return NEWS_PATH.test(path) ? cachedRecentGet<T>(localized) : cachedGet<T>(localized);
}

export async function backendGetRecent<T>(path: string): Promise<T | null> {
  if (BUILDING) await leaveForTheServer();
  return cachedRecentGet<T>(path);
}

export async function backendGetShared<T>(path: string): Promise<T | null> {
  if (BUILDING) await leaveForTheServer();
  return cachedGet<T>(path);
}

async function cachedGet<T>(path: string): Promise<T | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  return request<T>(path);
}

async function cachedRecentGet<T>(path: string): Promise<T | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(BACKEND_TAG);
  return request<T>(path);
}

export async function backendGetFresh<T>(path: string): Promise<T | null> {
  return request<T>(path, { cache: "no-store" });
}

export function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}


export interface SlugIndex {
  slugs: Record<string, string[]>;
  redirects: Record<string, Record<string, string>>;
}

const SEGMENT_OF_SECTION: Record<string, string> = { gallery: "omnidex" };

function renamedKeys<T>(table: Record<string, T> | undefined): Record<string, T> {
  return Object.fromEntries(
    Object.entries(table ?? {}).map(([section, value]) => [SEGMENT_OF_SECTION[section] ?? section, value]),
  );
}

export function slugIndexBySegment(index: SlugIndex | null): SlugIndex {
  return { slugs: renamedKeys(index?.slugs), redirects: renamedKeys(index?.redirects) };
}

const SLUG_INDEX_TTL_MS = 30_000;
let slugIndex: { at: number; sets: Record<string, Set<string>>; data: SlugIndex } | null = null;
let slugIndexLoading: Promise<void> | null = null;

export async function getSlugIndex(): Promise<{
  sets: Record<string, Set<string>>;
  data: SlugIndex;
}> {
  if (!slugIndex || Date.now() - slugIndex.at > SLUG_INDEX_TTL_MS) {
    slugIndexLoading ??= backendGetFresh<SlugIndex>("/api/slugs")
      .then((raw) => {
        if (!raw) throw new Error("Backend has no /api/slugs");
        const data = slugIndexBySegment(raw);
        const sets = Object.fromEntries(
          Object.entries(data.slugs).map(([segment, slugs]) => [segment, new Set(slugs)]),
        );
        slugIndex = { at: Date.now(), sets, data };
      })
      .finally(() => {
        slugIndexLoading = null;
      });
    try {
      await slugIndexLoading;
    } catch (error) {
      if (!slugIndex) throw error;
    }
  }
  return slugIndex!;
}
