import { UNINDEXED_ROBOTS } from "@/lib/index-policy";
import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { buttonClasses, EnglishNote, LeafHeading, Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { distinctNews, getNews, getNewsItem } from "@/lib/api";
import { inEnglish, localize } from "@/lib/localize";
import { absoluteUrl, alternatesFor, GAME_NAME, jsonLd, localePath, clip, fitTitle, shareMeta, twitterCard } from "@/lib/seo";
import { buildTimeSlugs } from "@/lib/site";

type Props = { params: Promise<{ locale: string; id: string }> };

export function generateStaticParams() {
  return buildTimeSlugs("id");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = await getNewsItem(id);
  if (!item) return {};
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const { title, shown } = fitTitle(localize(item.title, locale), `${GAME_NAME} ${t("nav.news")}`);
  const description = clip(
    localize(item.summary, locale) || t("news.itemDescription", { title: item.officialTitle }),
  );
  const href = `/news/${item.id}`;
  const share = shareMeta(locale, { title: shown, description, href });
  return {
    title,
    description,
    keywords: item.tags,
    robots: UNINDEXED_ROBOTS,
    alternates: alternatesFor(href, locale),
    openGraph: {
      ...share,
      type: "article",
      publishedTime: `${item.date}T00:00:00Z`,
      tags: item.tags,
    },
    twitter: twitterCard(share.images),
  };
}

async function Item({ params }: Props) {
  const { id } = await params;
  const [item, all] = await Promise.all([getNewsItem(id), getNews()]);
  if (!item) notFound();
  const [t, format, locale] = await Promise.all([
    getTranslations(),
    getSiteFormatter(),
    getLocale() as Promise<Locale>,
  ]);
  const title = localize(item.title, locale);
  const href = `/news/${item.id}`;
  const others = distinctNews(all.filter((other) => other.id !== item.id)).slice(0, 5);
  const summary = localize(item.summary, locale);
  const englishShown = inEnglish(item.title, locale) || inEnglish(item.summary, locale);
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: title,
      description: localize(item.summary, locale) || undefined,
      inLanguage: HTML_LANG[locale],
      datePublished: `${item.date}T00:00:00Z`,
      keywords: item.tags.join(", "),
      isBasedOn: item.sourceUrl,
      publisher: { "@type": "Organization", name: "Miracle Parade", url: absoluteUrl("/") },
      mainEntityOfPage: absoluteUrl(localePath(href, locale)),
      about: { "@type": "VideoGame", name: GAME_NAME },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: t("seo.home"), path: "/" },
        { name: t("nav.news"), path: "/news" },
        { name: title, path: href },
      ].map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: absoluteUrl(localePath(crumb.path, locale)),
      })),
    },
  ];
  return (
    <article className="sheet p-4 sm:p-[1.625rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <p className="text-small">
        <Link href="/news" className="link">
          {t("nav.news")}
        </Link>
      </p>
      <header className="mt-2 max-w-measure">
        <h1 lang={inEnglish(item.title, locale) ? "en" : undefined}>{title}</h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-small text-muted">
          <Tag>{t(`news.category.${item.category}`)}</Tag>
          <time dateTime={item.date}>
            {format.dateTime(new Date(`${item.date}T00:00:00Z`), {
              dateStyle: "long",
              timeZone: "UTC",
            })}
          </time>
        </p>
      </header>
      {summary && (
        <p className="mt-5 max-w-measure text-lead" lang={inEnglish(item.summary, locale) ? "en" : undefined}>
          {summary}
        </p>
      )}
      {englishShown && <EnglishNote className="mt-2">{t("detail.shownInEnglish")}</EnglishNote>}

      <div className="panel mt-6 flex max-w-measure flex-col items-start gap-2.5">
        {item.officialTitle.trim() !== (item.title.eng ?? "").trim() && (
          <p className="text-small">
            <b className="font-extrabold">{t("news.official")}:</b> <span lang="en">{item.officialTitle}</span>
          </p>
        )}
        {!summary && <p>{t("news.readFull")}</p>}
        <a href={item.sourceUrl} target="_blank" rel="noopener" className={buttonClasses()}>
          {t("news.readOfficial")}
        </a>
        {item.curated !== false && <p className="text-fine text-muted">{t("news.note")}</p>}
      </div>

      {locale === "eng" && item.tags.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <li key={tag}>
              <Tag>{tag}</Tag>
            </li>
          ))}
        </ul>
      )}

      {others.length > 0 && (
        <section aria-labelledby="more-news" className="mt-8">
          <LeafHeading id="more-news" title={t("news.more")} tone="starsea" variant="article" />
          <ul className="flex flex-col gap-1">
            {others.map((other) => (
              <li key={other.id}>
                <Link
                  href={`/news/${other.id}`}
                  className="link flex min-h-11 items-center py-2"
                  lang={inEnglish(other.title, locale) ? "en" : undefined}
                >
                  {localize(other.title, locale)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default function NewsItemPage(props: Props) {
  return (
    <div className="container-page pt-5 sm:pt-8">
      <Suspense fallback={<div className="sheet h-80 p-4 motion-safe:animate-pulse" aria-hidden />}>
        <Item {...props} />
      </Suspense>
    </div>
  );
}
