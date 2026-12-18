import { parseSitemapFile, SITEMAP_HEADERS, sitemapEntries, sitemapXml } from "@/lib/sitemap";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const wanted = parseSitemapFile((await params).file, true);
  const xml = wanted ? sitemapXml(await sitemapEntries(), wanted.locale, wanted.part) : null;
  if (!xml) return new Response("Not found", { status: 404 });
  return new Response(xml, { headers: SITEMAP_HEADERS });
}
