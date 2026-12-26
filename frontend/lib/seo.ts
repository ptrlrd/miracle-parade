import type { Metadata } from "next";
import { INDEXED_LOCALES, robotsFor, UNINDEXED_PAGES } from "@/lib/index-policy";
import { getLocale } from "next-intl/server";
import {
  DEFAULT_LOCALE,
  HTML_LANG,
  LOCALES,
  OG_LOCALE,
  type Locale,
} from "@/i18n/locales";
import { CARD_HEIGHT, CARD_WIDTH, shareCardUrl } from "@/lib/share-card/url";
import { SHARE_IMAGE, SITE_URL } from "@/lib/site";

export const GAME_NAME = "Petit Planet";
export const SITE_NAME = "Miracle Parade";

const LOCAL_GAME_NAME: Partial<Record<Locale, string>> = {
  jpn: "プチプラネット",
  chs: "星布谷地",
  cht: "星布谷地",
  fra: "P'tite Planète",
};

export function gameName(locale: Locale): string {
  return LOCAL_GAME_NAME[locale] ?? GAME_NAME;
}

const TITLE_ROOM = 62;
const DESCRIPTION_ROOM = 160;

export function clip(text: string, room = DESCRIPTION_ROOM): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= room) return flat;
  const cut = flat.slice(0, room);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("。"));
  if (sentence >= room * 0.5) return cut.slice(0, sentence + 1);
  const word = cut.lastIndexOf(" ");
  return `${cut.slice(0, word > room * 0.5 ? word : room - 1).replace(/[\s,;:·-]+$/, "")}…`;
}

export function fitTitle(
  name: string,
  tail: string = GAME_NAME,
): { title: Metadata["title"]; shown: string } {
  if (name.includes(SITE_NAME)) {
    const shown = `${name} - ${GAME_NAME} Wiki`;
    return { title: { absolute: shown }, shown };
  }
  const full = `${name} - ${tail}`;
  if (`${full} | ${SITE_NAME}`.length <= TITLE_ROOM)
    return { title: full, shown: full };
  const shown =
    [full, `${name} - ${GAME_NAME}`].find(
      (option) => option.length <= TITLE_ROOM,
    ) ?? name;
  return { title: { absolute: shown }, shown };
}

export function shareMeta(
  locale: Locale,
  page: {
    title: string;
    description: string;
    href: string;
    images?: ShareImage[];
  },
) {
  return {
    type: "website" as const,
    siteName: SITE_NAME,
    locale: OG_LOCALE[locale],
    alternateLocale: LOCALES.filter((other) => other !== locale).map((other) => OG_LOCALE[other]),
    title: page.title,
    description: page.description,
    url: localePath(page.href, locale),
    images: page.images ?? shareCardImages(locale, page.href, page.title),
  };
}

export function alternatesFor(
  href: string,
  locale: Locale,
): Metadata["alternates"] {
  const canonical = localePath(href, locale);
  if (INDEXED_LOCALES.length < 2) return { canonical };
  return {
    canonical,
    languages: {
      ...Object.fromEntries(
        INDEXED_LOCALES.map((l) => [HTML_LANG[l], localePath(href, l)]),
      ),
      "x-default": localePath(href, DEFAULT_LOCALE),
    },
  };
}

export function localePath(href: string, locale: Locale): string {
  const path = href === "/" ? "" : href;
  return locale === DEFAULT_LOCALE ? path || "/" : `/${locale}${path}`;
}

export function shareImages(): ShareImage[] {
  return [
    {
      url: SHARE_IMAGE,
      width: 1200,
      height: 630,
      alt: "Miracle Parade: wiki and community database",
    },
  ];
}

export interface ShareImage {
  url: string;
  width?: number;
  height?: number;
  type?: string;
  alt: string;
}

export function shareCardImages(locale: Locale, href: string, title: string): ShareImage[] {
  return [
    {
      url: shareCardUrl(locale, href),
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      alt: title.includes(SITE_NAME) ? title : `${title} - ${SITE_NAME}`,
    },
  ];
}

const LARGE_CARD_MIN_WIDTH = 300;
const LARGE_CARD_MIN_RATIO = 1.5;

function fillsLargeCard({ width, height }: ShareImage): boolean {
  return Boolean(width && height && width >= LARGE_CARD_MIN_WIDTH && width / height >= LARGE_CARD_MIN_RATIO);
}

export function twitterCard(images: ShareImage[]) {
  return {
    card: images.every(fillsLargeCard) ? ("summary_large_image" as const) : ("summary" as const),
    images,
  };
}

export async function pageMetadata(
  href: string,
  page: { title: string; description: string; images?: ShareImage[] },
): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;
  const { title, shown } = fitTitle(page.title);
  const description = clip(page.description);
  const openGraph = shareMeta(locale, { title: shown, description, href, images: page.images });
  return {
    title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph,
    twitter: twitterCard(openGraph.images),
    ...(UNINDEXED_PAGES.includes(href) ? { robots: robotsFor(href, locale) } : {}),
  };
}

export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path === "/" ? "" : path}`;
}
