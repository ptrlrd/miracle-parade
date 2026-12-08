import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Markdown, Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getGuide } from "@/lib/api";
import { localize } from "@/lib/localize";
import { faqPageData, plainText, splitFaq, tableOfContents } from "@/lib/markdown";
import type { FaqSection } from "@/lib/markdown";
import { absoluteUrl, alternatesFor, GAME_NAME, jsonLd, localePath, clip, fitTitle, shareMeta } from "@/lib/seo";
import { buildTimeSlugs } from "@/lib/site";

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return buildTimeSlugs("slug");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) return {};
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const name = localize(guide.name, locale);
  const { title, shown } = fitTitle(name, `${GAME_NAME} ${t("guides.titleSuffix")}`);
  const description = clip(
    localize(guide.description, locale) || plainText(localize(guide.notes, locale)).slice(0, 400),
  );
  const href = `/guides/${guide.slug}`;
  return {
    title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph: {
      ...shareMeta(locale, { title: shown, description, href }),
      type: "article",
      publishedTime: guide.createdAt,
      modifiedTime: guide.updatedAt,
    },
    twitter: { card: "summary_large_image" },
  };
}

function FaqBlock({ faq }: { faq: FaqSection }) {
  return (
    <section aria-labelledby={faq.id} className="mt-8 max-w-[72ch]">
      <h2 id={faq.id} className="scroll-mt-20">
        {faq.title}
      </h2>
      {faq.intro && <Markdown className="mt-3">{faq.intro}</Markdown>}
      {faq.items.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2.5">
          {faq.items.map((item, index) => (
            <li key={index}>
              <details name="faq" className="panel group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-subhead font-display font-extrabold [&::-webkit-details-marker]:hidden">
                  <span>{item.question}</span>
                  <span
                    aria-hidden
                    className="shrink-0 text-muted transition-transform group-open:rotate-45 motion-reduce:transition-none"
                  >
                    +
                  </span>
                </summary>
                <Markdown className="mt-2 pb-1">{item.answer}</Markdown>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function Article({ params }: Props) {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) notFound();
  const [t, format, locale] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getLocale() as Promise<Locale>,
  ]);
  const name = localize(guide.name, locale);
  const summary = localize(guide.description, locale);
  const body = localize(guide.notes, locale);
  const toc = tableOfContents(body);
  const { before, faq, after } = splitFaq(body);
  const href = `/guides/${guide.slug}`;
  const category = guide.category.value;
  const day = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "long", timeZone: "UTC" });
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: name,
      description: summary || undefined,
      inLanguage: HTML_LANG[locale],
      datePublished: guide.createdAt,
      dateModified: guide.updatedAt,
      author: guide.authors.map((author) => ({ "@type": "Person", name: author })),
      publisher: { "@type": "Organization", name: "Miracle Parade", url: absoluteUrl("/") },
      mainEntityOfPage: absoluteUrl(localePath(href, locale)),
      about: { "@type": "VideoGame", name: GAME_NAME },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: t("seo.home"), path: "/" },
        { name: t("nav.guides"), path: "/guides" },
        { name, path: href },
      ].map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: absoluteUrl(localePath(item.path, locale)),
      })),
    },
    ...(faq && faq.items.length > 0 ? [faqPageData(faq.items)] : []),
  ];
  return (
    <article className="sheet p-4 sm:p-[1.625rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <p className="text-small">
        <Link href="/guides" className="link">
          {t("nav.guides")}
        </Link>
      </p>
      <header className="mt-2 max-w-[72ch]">
        <h1>{name}</h1>
        {summary && <p className="mt-3 text-lead">{summary}</p>}
        <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-small text-muted">
          {category && <Tag>{t(`guides.category.${category}`)}</Tag>}
          <span>
            {t("guides.updated", { date: day(guide.updatedAt) })}
          </span>
          {guide.authors.length > 0 && (
            <span>{t("guides.by", { names: guide.authors.join(", ") })}</span>
          )}
        </p>
      </header>

      {toc.length > 2 && (
        <nav aria-labelledby="toc-heading" className="panel mt-6 max-w-[40rem]">
          <h2 id="toc-heading" className="text-subhead">
            {t("guides.contents")}
          </h2>
          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-small">
            {toc.map((entry, index) => (
              <li key={`${entry.id}-${index}`}>
                <a href={`#${entry.id}`} className="link">
                  {entry.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {faq ? (
        <>
          {before && <Markdown className="mt-6">{before}</Markdown>}
          <FaqBlock faq={faq} />
          {after && <Markdown className="mt-8">{after}</Markdown>}
        </>
      ) : body ? (
        <Markdown className="mt-6">{body}</Markdown>
      ) : (
        <p className="mt-6 text-muted">{t("guides.noBody")}</p>
      )}

      <footer className="mt-10 flex flex-wrap gap-x-5 gap-y-1 border-t-[3px] border-panel-edge pt-4 text-small">
        <span className="text-muted">{t("guides.footer")}</span>
        <Link href={`/contribute/edit?entry=${encodeURIComponent(guide.id)}`} className="link">
          {t("guides.edit")}
        </Link>
        <Link href={`/contribute/history?entry=${encodeURIComponent(guide.id)}`} className="link">
          {t("guides.history")}
        </Link>
      </footer>
    </article>
  );
}

export default function GuidePage(props: Props) {
  return (
    <div className="container-page pt-5 sm:pt-8">
      <Suspense fallback={<div className="sheet h-96 p-4 motion-safe:animate-pulse" aria-hidden />}>
        <Article {...props} />
      </Suspense>
    </div>
  );
}
