import { isLocale } from "@/i18n/locales";
import { backendUrl } from "@/lib/backend";
import { loadFinderItems } from "@/lib/finder-load";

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
    return new Response(JSON.stringify(await loadFinderItems(locale)), { headers: HEADERS });
  } catch {
    return unavailable();
  }
}
