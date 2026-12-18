import { cacheLife, cacheTag } from "next/cache";
import type { Locale } from "@/i18n/locales";
import { BACKEND_TAG } from "@/lib/backend";
import { loadBrowseData, parseIndexFile } from "@/lib/browse-load";
import type { RouteSegment } from "@/lib/entity-links";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=600, s-maxage=600, stale-while-revalidate=3000",
};

async function indexJson(segment: RouteSegment, locale: Locale): Promise<string> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  const { items } = await loadBrowseData(segment, locale);
  return JSON.stringify({ items });
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const target = parseIndexFile((await params).file);
  if (!target) return new Response("Not found", { status: 404 });
  try {
    return new Response(await indexJson(target.segment, target.locale), { headers: HEADERS });
  } catch {
    return new Response("Unavailable", { status: 503 });
  }
}
