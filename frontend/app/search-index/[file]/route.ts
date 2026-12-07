import { isLocale } from "@/i18n/locales";
import { backendGetFresh } from "@/lib/backend";
import type { IndexEntry } from "@/lib/search-index";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=600, s-maxage=600",
};

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const match = /^([a-z]{3})\.json$/.exec((await params).file);
  if (!match || !isLocale(match[1])) return new Response("Not found", { status: 404 });
  const entries = await backendGetFresh<IndexEntry[]>(`/api/search-index?lang=${match[1]}`);
  if (!entries) return new Response("[]", { status: 503, headers: { "Content-Type": HEADERS["Content-Type"] } });
  return new Response(JSON.stringify(entries), { headers: HEADERS });
}
