import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import type { NewsDetail, NewsItem } from "@/lib/api";
import { localize } from "@/lib/localize";
import { absoluteUrl, clip, GAME_NAME, localePath } from "@/lib/seo";

export function takeParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

export function newsInstant(item: Pick<NewsItem, "publishedUtc" | "date">): string {
  return item.publishedUtc ?? `${item.date}T00:00:00Z`;
}

export function newsModified(item: Pick<NewsItem, "publishedUtc" | "date" | "updatedAt">): string {
  const stamp = item.updatedAt && Number.isFinite(Date.parse(item.updatedAt)) ? item.updatedAt : "";
  const base = newsInstant(item);
  return stamp && Date.parse(stamp) > Date.parse(base) ? stamp : base;
}

export function adjacentNews<T extends { slug: string }>(
  newestFirst: readonly T[],
  slug: string,
): { newer: T | null; older: T | null } {
  const at = newestFirst.findIndex((item) => item.slug === slug);
  if (at < 0) return { newer: null, older: null };
  return { newer: newestFirst[at - 1] ?? null, older: newestFirst[at + 1] ?? null };
}

export function newsDescription(
  item: Pick<NewsItem, "summary" | "take">,
  locale: Locale,
  fallback: string,
): string {
  const lead = localize(item.summary, locale);
  if (lead) return clip(lead);
  const first = takeParagraphs(localize(item.take, locale))[0];
  return clip(first || fallback);
}

export function newsArticleData(
  item: NewsDetail,
  locale: Locale,
  headline: string,
  description: string,
  href: string,
) {
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline,
    description,
    inLanguage: HTML_LANG[locale],
    datePublished: newsInstant(item),
    dateModified: newsModified(item),
    ...(item.image ? { image: [item.image] } : {}),
    keywords: item.tags.length > 0 ? item.tags.join(", ") : undefined,
    isBasedOn: item.sourceUrl,
    publisher: { "@type": "Organization", name: "Miracle Parade", url: absoluteUrl("/") },
    author: { "@type": "Organization", name: "Miracle Parade", url: absoluteUrl("/") },
    mainEntityOfPage: absoluteUrl(localePath(href, locale)),
    about: { "@type": "VideoGame", name: GAME_NAME },
  };
}
