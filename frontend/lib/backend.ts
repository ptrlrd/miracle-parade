import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { BUILDING } from "@/lib/site";

export function backendUrl(): string {
  return (process.env.MP_API_URL ?? "").replace(/\/+$/, "");
}

export const BACKEND_TAG = "game-data";

const RETRY_PAUSE_MS = 250;

export async function retryOnce<T>(attempt: () => Promise<T>, pauseMs = RETRY_PAUSE_MS): Promise<T> {
  try {
    return await attempt();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    return attempt();
  }
}

const running = new Map<string, Promise<unknown>>();

function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  if (init) return fetchJson<T>(path, init);
  const shared = running.get(path) as Promise<T | null> | undefined;
  if (shared) return shared;
  const started = fetchJson<T>(path).finally(() => running.delete(path));
  running.set(path, started);
  return started;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  return retryOnce(async () => {
    const response = await fetch(`${backendUrl()}${path}`, {
      ...init,
      headers: { accept: "application/json" },
    });
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`Backend GET ${path} answered ${response.status}`);
    }
    return (await response.json()) as T;
  });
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

const SHORTEST_PRERENDERABLE_EXPIRE_S = 300;

async function replaceBuildCopySoon(): Promise<null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: SHORTEST_PRERENDERABLE_EXPIRE_S });
  cacheTag(BACKEND_TAG);
  return null;
}

async function leaveForTheServer(): Promise<void> {
  await replaceBuildCopySoon();
  await connection();
}

export async function deferDuringBuild(): Promise<void> {
  if (BUILDING) await leaveForTheServer();
}

const NEWS_PATH = /^\/api\/(news|datasets\/news|official-posts)/;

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

const SLUG_INDEX_TTL_MS = 30_000;
let slugIndex: { at: number; sets: Record<string, Set<string>>; data: SlugIndex } | null = null;
let slugIndexLoading: Promise<void> | null = null;

export async function getSlugIndex(): Promise<{
  sets: Record<string, Set<string>>;
  data: SlugIndex;
}> {
  if (!slugIndex || Date.now() - slugIndex.at > SLUG_INDEX_TTL_MS) {
    slugIndexLoading ??= backendGetFresh<SlugIndex>("/api/slugs")
      .then((data) => {
        if (!data) throw new Error("Backend has no /api/slugs");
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
