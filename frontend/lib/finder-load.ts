import { cacheLife, cacheTag } from "next/cache";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { BACKEND_TAG, backendGetShared, backendUrl, deferDuringBuild } from "@/lib/backend";
import type { DataTable } from "@/lib/data-tables";
import { buildFinderIndex, FINDER_TABLES, finderStarter, type FinderItem, type FinderStarter } from "@/lib/item-finder";
import { ENTITY_KINDS, type Entity } from "@/types/game-data";

export async function loadFinderItems(locale: Locale): Promise<FinderItem[]> {
  const [lists, tables] = await Promise.all([
    Promise.all(ENTITY_KINDS.map((kind) => backendGetShared<Entity[]>(`/api/${kind}?langs=${locale}`))),
    Promise.all(FINDER_TABLES.map((key) => backendGetShared<DataTable>(`/api/datasets/${key}?langs=${locale}`))),
  ]);
  const number = new Intl.NumberFormat(HTML_LANG[locale]);
  return buildFinderIndex({
    entities: lists.flatMap((list) => list ?? []),
    tables: Object.fromEntries(FINDER_TABLES.map((key, at) => [key, tables[at]])),
    locale,
    formatNumber: (value) => number.format(value),
  });
}

async function cachedStarter(locale: Locale): Promise<FinderStarter | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  return finderStarter(await loadFinderItems(locale));
}

export async function loadFinderStarter(locale: Locale): Promise<FinderStarter | null> {
  if (!backendUrl()) return null;
  await deferDuringBuild();
  return cachedStarter(locale).catch(() => null);
}
