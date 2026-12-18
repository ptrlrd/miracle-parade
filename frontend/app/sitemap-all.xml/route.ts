import { SITEMAP_HEADERS, sitemapIndexXml, sitemapEntries } from "@/lib/sitemap";

export async function GET() {
  const entries = await sitemapEntries();
  return new Response(sitemapIndexXml(entries.length, true), { headers: SITEMAP_HEADERS });
}
