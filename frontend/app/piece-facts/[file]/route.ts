import { cacheLife, cacheTag } from "next/cache";
import { isLocale, type Locale } from "@/i18n/locales";
import { BACKEND_TAG } from "@/lib/backend";
import { getPieceFacts } from "@/lib/calculator-data";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=600, s-maxage=600, stale-while-revalidate=3000",
};

const FACTS_FILE = /^([a-z]{3})\.json$/;

function parseFactsFile(file: string): Locale | null {
  const code = FACTS_FILE.exec(file)?.[1];
  return code && isLocale(code) ? code : null;
}

async function pieceFactsJson(locale: Locale): Promise<string> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  return JSON.stringify(await getPieceFacts(locale));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const locale = parseFactsFile((await params).file);
  if (!locale) return new Response("Not found", { status: 404 });
  try {
    return new Response(await pieceFactsJson(locale), { headers: HEADERS });
  } catch {
    return new Response("Unavailable", { status: 503 });
  }
}
