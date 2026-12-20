import {
  parseSitemapFile,
  SITEMAP_HEADERS,
  sitemapEntries,
  sitemapXml,
  URLS_PER_FILE,
} from "@/lib/sitemap";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const wanted = parseSitemapFile((await params).file);
  if (!wanted) return new Response("Not found", { status: 404 });
  const entries = await sitemapEntries();
  const xml =
    entries.length > URLS_PER_FILE ? sitemapXml(entries, wanted.locale, wanted.part) : null;
  if (!xml) return new Response("Not found", { status: 404 });
  return new Response(xml, { headers: SITEMAP_HEADERS });
}
