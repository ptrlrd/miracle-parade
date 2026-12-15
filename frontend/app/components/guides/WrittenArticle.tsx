import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { Markdown, Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { localize } from "@/lib/localize";
import { faqPageData, plainText, splitFaq, tableOfContents } from "@/lib/markdown";
import type { FaqSection } from "@/lib/markdown";
import {
  absoluteUrl,
  alternatesFor,
  GAME_NAME,
  gameName,
  jsonLd,
  localePath,
  clip,
  fitTitle,
  shareMeta,
} from "@/lib/seo";
import type { Localized } from "@/types/game-data";

export interface WrittenPage {
  id: string;
  name: Localized;
  description: Localized;
  notes?: Localized;
  createdAt: string;
  updatedAt: string;
  authors: string[];
}

export interface Crumb {
  name: string;
  path: string;
}

export async function writtenMetadata(
  page: WrittenPage,
  href: string,
  titleSuffix: string,
  heading?: string,
): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;
  const name = heading ?? localize(page.name, locale);
  const { title, shown } = fitTitle(name, `${gameName(locale)} ${titleSuffix}`);
  const description = clip(
    localize(page.description, locale) || plainText(localize(page.notes, locale)).slice(0, 400),
  );
  return {
    title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph: {
      ...shareMeta(locale, { title: shown, description, href }),
      type: "article",
      publishedTime: page.createdAt,
      modifiedTime: page.updatedAt,
    },
    twitter: { card: "summary_large_image" },
  };
}

function FaqBlock({ faq }: { faq: FaqSection }) {
  return (
    <section aria-labelledby={faq.id} className="mt-8 max-w-measure">
      <h2 id={faq.id} className="leaf-h2 scroll-mt-20">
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

export async function WrittenArticle({
  page,
  href,
  trail,
  tag,
  words,
  heading,
  lead,
}: {
  page: WrittenPage;
  href: string;
  trail: Crumb[];
  tag?: string | null;
  words: { noBody: string; footer: string; edit: string };
  heading?: string;
  lead?: ReactNode;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations(),
    getSiteFormatter(),
    getLocale() as Promise<Locale>,
  ]);
  const name = heading ?? localize(page.name, locale);
  const summary = localize(page.description, locale);
  const body = localize(page.notes, locale);
  const toc = tableOfContents(body);
  const { before, faq, after } = splitFaq(body);
  const day = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "long", timeZone: "UTC" });
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: name,
      description: summary || undefined,
      inLanguage: HTML_LANG[locale],
      datePublished: page.createdAt,
      dateModified: page.updatedAt,
      author: page.authors.map((author) => ({ "@type": "Person", name: author })),
      publisher: { "@type": "Organization", name: "Miracle Parade", url: absoluteUrl("/") },
      mainEntityOfPage: absoluteUrl(localePath(href, locale)),
      about: { "@type": "VideoGame", name: GAME_NAME },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [{ name: t("seo.home"), path: "/" }, ...trail, { name, path: href }].map(
        (item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          item: absoluteUrl(localePath(item.path, locale)),
        }),
      ),
    },
    ...(faq && faq.items.length > 0 ? [faqPageData(faq.items)] : []),
  ];
  return (
    <article className="sheet section-starsea p-4 sm:p-[1.625rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <p className="flex flex-wrap gap-x-2 text-small">
        {trail.map((crumb, index) => (
          <span key={crumb.path} className="flex gap-x-2">
            {index > 0 && <span aria-hidden>›</span>}
            <Link href={crumb.path} className="link">
              {crumb.name}
            </Link>
          </span>
        ))}
      </p>
      <header className="mt-2 max-w-measure">
        <h1>{name}</h1>
        {summary && <p className="mt-3 text-lead">{summary}</p>}
        <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-small text-muted">
          {tag && <Tag>{tag}</Tag>}
          <span>
            {t("guides.updated", { date: day(page.updatedAt) })}
          </span>
          {page.authors.length > 0 && (
            <span>{t("guides.by", { names: page.authors.join(", ") })}</span>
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

      {lead}
      {faq ? (
        <>
          {before && <Markdown className="mt-6">{before}</Markdown>}
          <FaqBlock faq={faq} />
          {after && <Markdown className="mt-8">{after}</Markdown>}
        </>
      ) : body ? (
        <Markdown className="mt-6">{body}</Markdown>
      ) : (
        <p className="mt-6 text-muted">{words.noBody}</p>
      )}

      <footer className="mt-10 flex flex-wrap gap-x-5 gap-y-1 border-t-[3px] border-panel-edge pt-4 text-small">
        <span className="text-muted">{words.footer}</span>
        <Link href={`/contribute/edit?entry=${encodeURIComponent(page.id)}`} className="link">
          {words.edit}
        </Link>
        <Link href={`/contribute/history?entry=${encodeURIComponent(page.id)}`} className="link">
          {t("guides.history")}
        </Link>
      </footer>
    </article>
  );
}
