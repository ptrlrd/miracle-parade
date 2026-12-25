import { cacheLife, cacheTag } from "next/cache";
import { isLocale, type Locale } from "@/i18n/locales";
import { BACKEND_TAG } from "@/lib/backend";
import { getRecipeFinderData } from "@/lib/calculator-data";

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=600, s-maxage=600, stale-while-revalidate=3000",
};

const INDEX_FILE = /^([a-z]{3})\.json$/;

function parseFinderFile(file: string): Locale | null {
  const code = INDEX_FILE.exec(file)?.[1];
  return code && isLocale(code) ? code : null;
}

async function finderJson(locale: Locale): Promise<string> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  const { recipes, ingredients, unrecorded } = await getRecipeFinderData(locale);
  return JSON.stringify({ recipes, ingredients, unrecorded });
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const locale = parseFinderFile((await params).file);
  if (!locale) return new Response("Not found", { status: 404 });
  try {
    return new Response(await finderJson(locale), { headers: HEADERS });
  } catch {
    return new Response("Unavailable", { status: 503 });
  }
}
