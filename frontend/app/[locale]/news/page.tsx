import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { JumpRow, LeafHeading } from "@/app/components/ui";
import { EntryCard, EntryTag } from "@/app/components/ui/EntryCard";
import type { Locale } from "@/i18n/locales";
import { distinctNews, getNews, getOfficialPosts, newsHref } from "@/lib/api";
import { inEnglish, localize } from "@/lib/localize";
import { newsInstant } from "@/lib/news";
import { PACIFIC_ZONE, pacificDay, pacificIsoDay } from "@/lib/pacific";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/news", { title: t("nav.news"), description: t("news.lead") });
}

export default async function NewsPage() {
  const t = await getTranslations();
  const format = await getSiteFormatter();
  const locale = (await getLocale()) as Locale;
  const [all, posts] = await Promise.all([getNews(), getOfficialPosts()]);
  const items = distinctNews(all);
  const months = Map.groupBy(items, (item) => pacificIsoDay(newsInstant(item)).slice(0, 7));
  const EAGER_COVERS = 4;
  const position = new Map(items.map((item, at) => [item.id, at]));
  const list =
    items.length === 0 ? (
      <p className="text-muted">{t("news.empty")}</p>
    ) : (
      <div className="flex flex-col gap-8">
        {[...months].map(([month, entries]) => (
          <section key={month} aria-labelledby={`month-${month}`}>
            <h2 id={`month-${month}`} className="news-month text-subhead">
              {format.dateTime(new Date(`${month}-01T00:00:00Z`), {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </h2>
            <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3 sm:gap-4">
              {entries.map((item) => {
                const summary = localize(item.summary, locale);
                return (
                  <li key={item.id} id={item.id} className="min-w-0">
                    <EntryCard
                      href={newsHref(item.slug)}
                      title={localize(item.title, locale)}
                      titleLang={inEnglish(item.title, locale) ? "en" : undefined}
                      description={summary || undefined}
                      descriptionLang={inEnglish(item.summary, locale) ? "en" : undefined}
                      descriptionLines={3}
                      tone="starsea-call"
                      hero={
                        item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.image}
                            alt=""
                            width={1920}
                            height={1080}
                            loading={(position.get(item.id) ?? 0) < EAGER_COVERS ? "eager" : "lazy"}
                            decoding="async"
                            className="entry-card-picture"
                          />
                        ) : undefined
                      }
                      kicker={
                        <>
                          <EntryTag>{t(`news.category.${item.category}`)}</EntryTag>
                          <time dateTime={newsInstant(item)}>{pacificDay(format, newsInstant(item))}</time>
                        </>
                      }
                    />
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    );
  return (
    <>
      <PageData
        href="/news"
        titleKey="nav.news"
        descriptionKey="news.lead"
        kind="CollectionPage"
      />
      <PageBand title={t("nav.news")} lead={t("news.lead")} />
      <PageBody>
        {months.size >= 3 && (
          <JumpRow
            label={t("news.jump")}
            chips={[...months.keys()].map((month) => ({
              id: `month-${month}`,
              label: format.dateTime(new Date(`${month}-01T00:00:00Z`), { month: "short", year: "numeric", timeZone: "UTC" }),
            }))}
          />
        )}
        {posts.length === 0 ? (
          <div className="mt-6">
            {list}
            <p className="mt-6 text-small text-muted">{t("news.note")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-6">
            <div className="min-w-0">
              {list}
              <p className="mt-6 text-small text-muted">{t("news.note")}</p>
            </div>
            <section aria-labelledby="official-posts" className="min-w-0 max-lg:order-first">
              <LeafHeading id="official-posts" title={t("news.posts.title")} tone="starsea" className="mb-1" />
              <p className="text-small text-muted">{t("news.posts.note")}</p>
              <ol className="relative -mx-(--spacing-gutter) mt-3 flex snap-x gap-3 overflow-x-auto px-(--spacing-gutter) pb-2 lg:mx-0 lg:snap-none lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
                {posts.map((post) => (
                  <li key={post.id} className="w-[16.5rem] flex-none snap-start lg:w-auto">
                    <article className="panel flex h-full flex-col gap-1.5">
                      <time dateTime={post.publishedAt} className="text-small text-muted">
                        {format.dateTime(new Date(post.publishedAt), {
                          dateStyle: "medium",
                          timeZone: PACIFIC_ZONE,
                        })}
                      </time>
                      <h3 className="font-extrabold [overflow-wrap:anywhere]">{post.title}</h3>
                      {post.excerpt && (
                        <p className="text-small [overflow-wrap:anywhere]">{post.excerpt}</p>
                      )}
                      <p className="mt-auto text-small">
                        <a
                          href={post.url}
                          target="_blank"
                          rel="noopener nofollow"
                          className="link inline-flex min-h-11 items-center sm:min-h-0"
                        >
                          {t("news.posts.view")}
                          <span className="sr-only">: {post.title}</span>
                        </a>
                      </p>
                    </article>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </PageBody>
    </>
  );
}
