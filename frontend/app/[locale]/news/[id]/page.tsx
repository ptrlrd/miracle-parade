import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import { getSiteFormatter } from "@/i18n/server-format";
import { buttonClasses, EnglishNote, LeafHeading, Tag } from "@/app/components/ui";
import { KeyDateList, RelatedList, RewardList } from "@/app/components/news/NewsParts";
import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { distinctNews, getEntitiesByIds, getNews, getNewsDetail } from "@/lib/api";
import { hasOurTake, newsRobots } from "@/lib/index-policy";
import { inEnglish, localize } from "@/lib/localize";
import {
  adjacentNews,
  newsArticleData,
  newsDescription,
  newsInstant,
  newsModified,
  takeParagraphs,
} from "@/lib/news";
import { pacificDay } from "@/lib/pacific";
import {
  absoluteUrl,
  alternatesFor,
  fitTitle,
  GAME_NAME,
  jsonLd,
  localePath,
  shareMeta,
} from "@/lib/seo";
import { newsShareImages } from "@/lib/share-picture";
import { buildTimeSlugs } from "@/lib/site";
import type { Entity } from "@/types/game-data";

type Props = { params: Promise<{ locale: string; id: string }> };

export const unstable_paramMatching = { id: "blocking" };

export function generateStaticParams() {
  return buildTimeSlugs("id");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const item = await getNewsDetail(id, locale);
  if (!item) return {};
  const format = await getSiteFormatter();
  const name = localize(item.title, locale);
  const { title, shown } = fitTitle(name, `${GAME_NAME} ${t("nav.news")}`);
  const description = newsDescription(
    item,
    locale,
    t("news.metaFallback", { title: item.officialTitle.replace(/[.!?。]+$/, ""), date: pacificDay(format, newsInstant(item)) }),
  );
  const href = `/news/${item.slug}`;
  const share = shareMeta(locale, { title: shown, description, href });
  const images = item.image ? await newsShareImages(item.image, name) : share.images;
  return {
    title,
    description,
    keywords: item.tags,
    robots: newsRobots(href, locale, hasOurTake(item)),
    alternates: alternatesFor(href, locale),
    openGraph: {
      ...share,
      images,
      type: "article",
      publishedTime: newsInstant(item),
      modifiedTime: newsModified(item),
      tags: item.tags,
    },
    twitter: { card: "summary_large_image" as const, images },
  };
}

async function Item({ params }: Props) {
  const { id } = await params;
  const locale = (await getLocale()) as Locale;
  const [item, all, t, format] = await Promise.all([
    getNewsDetail(id, locale),
    getNews(),
    getTranslations(),
    getSiteFormatter(),
  ]);
  if (!item) notFound();
  const href = `/news/${item.slug}`;
  if (id !== item.slug) permanentRedirect(localePath(href, locale));

  const ids = [
    ...item.rewards.flatMap((reward) => (reward.entityId ? [reward.entityId] : [])),
    ...item.related,
  ];
  const found = await getEntitiesByIds(ids);
  const byId = new Map<string, Entity>(found.map((entity) => [entity.id, entity]));
  const related = item.related.flatMap((key) => byId.get(key) ?? []);

  const title = localize(item.title, locale);
  const published = newsInstant(item);
  const modified = newsModified(item);
  const publishedDay = pacificDay(format, published);
  const modifiedDay = pacificDay(format, modified);
  const summary = localize(item.summary, locale);
  const paragraphs = takeParagraphs(localize(item.take, locale));
  const ours = Boolean(summary) || paragraphs.length > 0;
  const takeInEnglish = inEnglish(item.take, locale) || inEnglish(item.summary, locale);
  const { newer, older } = adjacentNews(distinctNews(all), item.slug);
  const body = item.body;
  const bodyInEnglish = Boolean(body) && body?.locale !== locale;
  const description = newsDescription(item, locale, "");
  const data = [
    newsArticleData(item, locale, title, description || item.officialTitle, href),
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
  const sideBySide = item.keyDates.length > 0 && item.rewards.length > 0;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <PageBand
        crumb={{ href: "/news", label: t("nav.news") }}
        title={<span lang={inEnglish(item.title, locale) ? "en" : undefined}>{title}</span>}
      >
        <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-small text-muted">
          <Tag>{t(`news.category.${item.category}`)}</Tag>
          <time dateTime={published}>{publishedDay}</time>
          {modifiedDay !== publishedDay && (
            <span>
              <time dateTime={modified}>{t("news.updated", { date: modifiedDay })}</time>
            </span>
          )}
        </p>
      </PageBand>
      <PageBody className="gap-0">
        <article className="max-w-3xl">
          {item.image && (
            <div className="aspect-video w-full overflow-hidden rounded-panel border-2 border-line bg-panel">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.image}
                alt={t("news.coverAlt", { title })}
                width={1920}
                height={1080}
                fetchPriority="high"
                decoding="async"
                className="size-full object-cover"
              />
            </div>
          )}

          {ours ? (
            <section aria-labelledby="our-take" className="mt-6 max-w-measure">
              <LeafHeading id="our-take" title={t("news.takeTitle")} tone="starsea" variant="article" />
              <div
                className="flex flex-col gap-3"
                lang={takeInEnglish ? "en" : undefined}
              >
                {summary && <p className="text-lead">{summary}</p>}
                {paragraphs.map((paragraph, at) => (
                  <p key={at}>{paragraph}</p>
                ))}
              </div>
              {takeInEnglish && <EnglishNote className="mt-2">{t("detail.shownInEnglish")}</EnglishNote>}
            </section>
          ) : (
            <p className="mt-6 max-w-measure text-lead">
              {t("news.intro", { category: t(`news.category.${item.category}`), date: publishedDay })}
            </p>
          )}

          {(item.keyDates.length > 0 || item.rewards.length > 0) && (
            <div className={sideBySide ? "mt-6 grid gap-3 sm:grid-cols-2" : "mt-6 max-w-measure"}>
              {item.keyDates.length > 0 && (
                <section aria-labelledby="key-dates" className="panel">
                  <LeafHeading id="key-dates" title={t("news.keyDates")} tone="starsea" />
                  <KeyDateList dates={item.keyDates} locale={locale} format={format} />
                </section>
              )}
              {item.rewards.length > 0 && (
                <section aria-labelledby="rewards" className="panel">
                  <LeafHeading id="rewards" title={t("news.rewards")} tone="starsea" />
                  <RewardList rewards={item.rewards} entities={byId} locale={locale} format={format} />
                </section>
              )}
            </div>
          )}

          {related.length > 0 && (
            <section aria-labelledby="related" className="mt-6">
              <LeafHeading id="related" title={t("news.related")} tone="starsea" />
              <RelatedList entities={related} locale={locale} />
            </section>
          )}

          <section
            aria-labelledby="official"
            className={ours ? "mt-8 border-t-2 border-line pt-6" : "mt-6"}
          >
            <LeafHeading id="official" title={t("news.officialHeading")} tone="starsea" variant="article" />
            <p className="max-w-measure text-small text-muted">{t("news.officialNote")}</p>
            {bodyInEnglish && <EnglishNote className="mt-1">{t("detail.shownInEnglish")}</EnglishNote>}
            {body ? (
              <div
                className="prose-wiki news-official mt-4"
                lang={HTML_LANG[body.locale]}
                dangerouslySetInnerHTML={{ __html: body.html }}
              />
            ) : (
              <p className="mt-4 max-w-measure">{t("news.readFull")}</p>
            )}
            <p className="mt-5">
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noopener"
                className={buttonClasses()}
              >
                {t("news.readOfficialSite")}
                <ExternalLink aria-hidden className="size-4" strokeWidth={2.6} />
              </a>
            </p>
            {item.officialTitle.trim() !== (item.title.eng ?? "").trim() && (
              <p className="mt-3 text-small">
                <b className="font-extrabold">{t("news.official")}:</b>{" "}
                <span lang="en">{item.officialTitle}</span>
              </p>
            )}
          </section>

          {item.curated !== false && <p className="mt-6 text-fine text-muted">{t("news.note")}</p>}

          <nav aria-label={t("nav.news")} className="mt-8 grid gap-2 sm:grid-cols-2">
            {older ? (
              <Link
                href={`/news/${older.slug}`}
                rel="prev"
                className="link flex min-h-11 flex-col justify-center rounded-ctl border-2 border-line px-3.5 py-2"
                lang={inEnglish(older.title, locale) ? "en" : undefined}
              >
                <span className="text-fine text-muted">{t("news.older")}</span>
                <span className="font-bold [overflow-wrap:anywhere]">{localize(older.title, locale)}</span>
              </Link>
            ) : (
              <span />
            )}
            {newer ? (
              <Link
                href={`/news/${newer.slug}`}
                rel="next"
                className="link flex min-h-11 flex-col justify-center rounded-ctl border-2 border-line px-3.5 py-2 sm:text-right"
                lang={inEnglish(newer.title, locale) ? "en" : undefined}
              >
                <span className="text-fine text-muted">{t("news.newer")}</span>
                <span className="font-bold [overflow-wrap:anywhere]">{localize(newer.title, locale)}</span>
              </Link>
            ) : (
              <span />
            )}
          </nav>
          <p className="mt-3">
            <Link href="/news" className="link inline-flex min-h-11 items-center font-bold">
              {t("news.allNews")}
            </Link>
          </p>
        </article>
      </PageBody>
    </>
  );
}

export default function NewsItemPage(props: Props) {
  return (
    <ContentBoundary fallback={<div className="min-h-svh motion-safe:animate-pulse" aria-hidden />}>
      <Item {...props} />
    </ContentBoundary>
  );
}
