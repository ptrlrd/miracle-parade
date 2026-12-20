import { mainSitemapXml, SITEMAP_HEADERS, sitemapEntries } from "@/lib/sitemap";

export async function GET() {
  return new Response(mainSitemapXml(await sitemapEntries()), {
    headers: SITEMAP_HEADERS,
  });
}
