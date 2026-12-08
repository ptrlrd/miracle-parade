import { HTML_LANG, isLocale } from "@/i18n/locales";
import { backendGetShared, backendUrl } from "@/lib/backend";
import type { DataTable } from "@/lib/data-tables";
import { buildFinderIndex, FINDER_TABLES } from "@/lib/item-finder";
import { ENTITY_KINDS, type Entity } from "@/types/game-data";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=600, s-maxage=600",
};

function unavailable(): Response {
  return new Response("[]", { status: 503, headers: { "Content-Type": HEADERS["Content-Type"] } });
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const match = /^([a-z]{3})\.json$/.exec((await params).file);
  const locale = match?.[1];
  if (!locale || !isLocale(locale)) return new Response("Not found", { status: 404 });
  if (!backendUrl()) return unavailable();
  try {
    const [lists, tables] = await Promise.all([
      Promise.all(
        ENTITY_KINDS.map((kind) => backendGetShared<Entity[]>(`/api/${kind}?langs=${locale}`)),
      ),
      Promise.all(
        FINDER_TABLES.map((key) => backendGetShared<DataTable>(`/api/datasets/${key}?langs=${locale}`)),
      ),
    ]);
    const number = new Intl.NumberFormat(HTML_LANG[locale]);
    const index = buildFinderIndex({
      entities: lists.flatMap((list) => list ?? []),
      tables: Object.fromEntries(FINDER_TABLES.map((key, at) => [key, tables[at]])),
      locale,
      formatNumber: (value) => number.format(value),
    });
    return new Response(JSON.stringify(index), { headers: HEADERS });
  } catch {
    return unavailable();
  }
}
