import type { NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locales";
import { labelSkinResults } from "@/lib/tool-skins";
import { search, searchData, type SearchResponse } from "@/lib/api";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = (params.get("q") ?? "").slice(0, 80);
  const lang = params.get("lang");
  const locale = isLocale(lang) ? lang : DEFAULT_LOCALE;
  const limit = Number(params.get("limit"));
  const perGroup = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 20) : 5;

  const [groups, data] = await Promise.all([
    search(query, locale, { perGroup }).then((found) => labelSkinResults(found, locale)),
    searchData(query, locale),
  ]);
  const body: SearchResponse = {
    query,
    locale,
    total: groups.reduce((sum, group) => sum + group.results.length, 0) + data.length,
    groups,
    data,
  };
  return Response.json(body, {
    headers: { "Cache-Control": "public, max-age=60, s-maxage=60" },
  });
}
