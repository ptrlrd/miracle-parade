import type { MetadataRoute } from "next";
import { LOCALES, DEFAULT_LOCALE } from "@/i18n/locales";
import { backendGet, backendUrl, type SlugIndex } from "@/lib/backend";
import { SITE_URL } from "@/lib/site";

const PAGES = [
  "",
  "/neighbors",
  "/gallery",
  "/furniture",
  "/recipes",
  "/starsea",
  "/calendar",
  "/news",
  "/changelog",
  "/developers",
  "/privacy",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = [...PAGES];
  if (backendUrl()) {
    const index = await backendGet<SlugIndex>("/api/slugs");
    for (const [segment, slugs] of Object.entries(index?.slugs ?? {})) {
      for (const slug of slugs) paths.push(`/${segment}/${encodeURIComponent(slug)}`);
    }
  }
  return paths.map((path) => ({
    url: `${SITE_URL}${path}`,
    alternates: {
      languages: Object.fromEntries(
        LOCALES.map((locale) => [
          locale === "jpn" ? "ja" : "en",
          `${SITE_URL}${locale === DEFAULT_LOCALE ? "" : `/${locale}`}${path}`,
        ]),
      ),
    },
  }));
}
