import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getNews, getOfficialPosts } from "@/lib/api";
import { localize } from "@/lib/localize";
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
  const [items, posts] = await Promise.all([getNews(), getOfficialPosts()]);
  const list =
    items.length === 0 ? (
      <p className="text-muted">{t("news.empty")}</p>
    ) : (
      <ol className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id} id={item.id}>
            <article className="panel flex flex-col gap-2">
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-small text-muted">
                <Tag>{t(`news.category.${item.category}`)}</Tag>
                <time dateTime={item.date}>
                  {format.dateTime(new Date(`${item.date}T00:00:00Z`), {
                    dateStyle: "long",
                    timeZone: "UTC",
                  })}
                </time>
              </p>
              <h2 className="text-heading">
                <Link href={`/news/${item.id}`} className="link">
                  {localize(item.title, locale)}
                </Link>
              </h2>
              {localize(item.summary, locale) && (
                <p className="max-w-measure">{localize(item.summary, locale)}</p>
              )}
              <p className="text-small">
                <b className="font-extrabold">{t("news.official")}:</b>{" "}
                <a href={item.sourceUrl} target="_blank" rel="noopener" className="link">
                  {item.curated === false ? t("news.readOfficial") : item.officialTitle}
                </a>
              </p>
              {item.tags.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <li
                      key={tag}
                      className="rounded-full bg-panel-edge px-2 text-fine leading-5 font-bold"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </li>
        ))}
      </ol>
    );
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/news"
        titleKey="nav.news"
        descriptionKey="news.lead"
        kind="CollectionPage"
      />
      <div className="sheet p-4 sm:p-[1.625rem]">
        <header className="max-w-measure">
          <h1>{t("nav.news")}</h1>
          <p className="mt-3 text-lead">{t("news.lead")}</p>
        </header>
        {posts.length === 0 ? (
          <div className="mt-6">
            {list}
            <p className="mt-6 text-small text-muted">{t("news.note")}</p>
          </div>
        ) : (
          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-6">
            <div className="min-w-0">
              {list}
              <p className="mt-6 text-small text-muted">{t("news.note")}</p>
            </div>
            <section aria-labelledby="official-posts" className="min-w-0">
              <h2 id="official-posts" className="text-subhead">
                {t("news.posts.title")}
              </h2>
              <p className="mt-1.5 text-small text-muted">{t("news.posts.note")}</p>
              <ol className="mt-3 flex flex-col gap-3">
                {posts.map((post) => (
                  <li key={post.id}>
                    <article className="panel flex flex-col gap-1.5">
                      <time dateTime={post.publishedAt} className="text-small text-muted">
                        {format.dateTime(new Date(post.publishedAt), {
                          dateStyle: "medium",
                          timeZone: "UTC",
                        })}
                      </time>
                      <h3 className="font-extrabold [overflow-wrap:anywhere]">{post.title}</h3>
                      {post.excerpt && (
                        <p className="text-small [overflow-wrap:anywhere]">{post.excerpt}</p>
                      )}
                      <p className="text-small">
                        <a
                          href={post.url}
                          target="_blank"
                          rel="noopener nofollow"
                          className="link"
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
      </div>
    </div>
  );
}
