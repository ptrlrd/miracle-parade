import { SITEMAP_HEADERS, sitemapIndexXml, sitemapPaths } from "@/lib/sitemap";

export async function GET() {
  const paths = await sitemapPaths();
  return new Response(sitemapIndexXml(paths.length, true), { headers: SITEMAP_HEADERS });
}
