import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { DEFAULT_LOCALE, HTML_LANG, LOCALES, type Locale } from "@/i18n/locales";
import { SITE_URL } from "@/lib/site";

export const GAME_NAME = "Petit Planet";

export function localePath(href: string, locale: Locale): string {
  const path = href === "/" ? "" : href;
  return locale === DEFAULT_LOCALE ? path || "/" : `/${locale}${path}`;
}

export function alternatesFor(href: string, locale: Locale): Metadata["alternates"] {
  return {
    canonical: localePath(href, locale),
    languages: {
      ...Object.fromEntries(LOCALES.map((l) => [HTML_LANG[l], localePath(href, l)])),
      "x-default": localePath(href, DEFAULT_LOCALE),
    },
  };
}

export function shareImages(locale: Locale) {
  return [
    {
      url: localePath("/opengraph-image", locale),
      width: 1200,
      height: 630,
      alt: "Miracle Parade: Petit Planet wiki and database",
    },
  ];
}

export async function pageMetadata(
  href: string,
  page: { title: string; description: string },
): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;
  const title = `${page.title} - ${GAME_NAME}`;
  return {
    title,
    description: page.description,
    alternates: alternatesFor(href, locale),
    openGraph: {
      title,
      description: page.description,
      url: localePath(href, locale),
      images: shareImages(locale),
    },
    twitter: { card: "summary_large_image" },
  };
}

export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\u003c");
}

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path === "/" ? "" : path}`;
}
