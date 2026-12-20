import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ChevronDown, ListOrdered } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { LeafHeading, Markdown, Tag, TONE_CLASS, type LeafTone } from "@/app/components/ui";
import { QaFilter } from "./QaFilter";
import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { localize } from "@/lib/localize";
import { faqPageData, plainText, splitFaq, splitQa, tableOfContents } from "@/lib/markdown";
import type { FaqItem, FaqSection, QaSplit } from "@/lib/markdown";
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
  twitterCard,
} from "@/lib/seo";
import type { Localized } from "@/types/game-data";
import { SharePage } from "@/app/components/share/SharePage";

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
  const share = shareMeta(locale, { title: shown, description, href });
  return {
    title,
    description,
    alternates: alternatesFor(href, locale),
    openGraph: {
      ...share,
      type: "article",
      publishedTime: page.createdAt,
      modifiedTime: page.updatedAt,
    },
    twitter: twitterCard(share.images),
  };
}

function Answers({ items, name, filterable = false }: { items: FaqItem[]; name: string; filterable?: boolean }) {
  return (
    <ul className="mt-4 flex flex-col gap-2.5">
      {items.map((item, index) => (
        <li key={index} data-qa={filterable ? `${item.question} ${plainText(item.answer)}` : undefined}>
          <details name={name} className="panel group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-subhead font-display font-extrabold [&::-webkit-details-marker]:hidden">
              <span>{item.question}</span>
              <ChevronDown
                aria-hidden
                className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
                strokeWidth={2.6}
              />
            </summary>
            <Markdown className="mt-2 pb-1">{item.answer}</Markdown>
          </details>
        </li>
      ))}
    </ul>
  );
}

function FaqBlock({ faq }: { faq: FaqSection }) {
  return (
    <section aria-labelledby={faq.id} className="mt-8 max-w-measure">
      <h2 id={faq.id} className="leaf-h2 scroll-mt-20">
        {faq.title}
      </h2>
      {faq.intro && <Markdown className="mt-3">{faq.intro}</Markdown>}
      {faq.items.length > 0 && <Answers items={faq.items} name="faq" />}
    </section>
  );
}

function QaBlock({ qa, filter }: { qa: QaSplit; filter: ReactNode }) {
  return (
    <>
      {qa.before && <Markdown className="mt-6">{qa.before}</Markdown>}
      {filter}
      <div id="qa-list">
        {qa.sections.map((section) => (
          <section key={section.id} data-qa-section aria-labelledby={section.id} className="mt-8 max-w-measure">
            <h2 id={section.id} className="leaf-h2 scroll-mt-20">
              {section.title}
            </h2>
            {section.intro && <Markdown className="mt-3">{section.intro}</Markdown>}
            {section.items.length > 0 && <Answers items={section.items} name={`qa-${section.id}`} filterable />}
          </section>
        ))}
      </div>
    </>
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
  tone = "starsea",
  trimBody,
}: {
  page: WrittenPage;
  href: string;
  trail: Crumb[];
  tag?: string | null;
  words: { noBody: string; footer: string; edit: string };
  heading?: string;
  lead?: ReactNode;
  tone?: LeafTone;
  trimBody?: (markdown: string) => string;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations(),
    getSiteFormatter(),
    getLocale() as Promise<Locale>,
  ]);
  const name = heading ?? localize(page.name, locale);
  const summary = localize(page.description, locale);
  const written = localize(page.notes, locale);
  const body = trimBody ? trimBody(written) : written;
  const toc = tableOfContents(body);
  const { before, faq, after } = splitFaq(body);
  const qa = faq ? null : splitQa(body);
  const qaTotal = qa?.sections.reduce((sum, section) => sum + section.items.length, 0) ?? 0;
  const faqItems = faq?.items ?? qa?.sections.flatMap((section) => section.items) ?? [];
  const showToc = toc.length > 2;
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
    ...(faqItems.length > 0 ? [faqPageData(faqItems)] : []),
  ];
  const content = qa ? (
    <QaBlock
      qa={qa}
      filter={
        <QaFilter
          target="qa-list"
          total={qaTotal}
          words={{
            label: t("guides.qaFilter"),
            placeholder: t("guides.qaPlaceholder"),
            none: t("guides.qaNone"),
            clear: t("data.clearFilter"),
            count: t("guides.qaCount", { shown: "{shown}", total: "{total}" }),
          }}
        />
      }
    />
  ) : faq ? (
    <>
      {before && <Markdown className="mt-6">{before}</Markdown>}
      <FaqBlock faq={faq} />
      {after && <Markdown className="mt-8">{after}</Markdown>}
    </>
  ) : body ? (
    <Markdown className="mt-6">{body}</Markdown>
  ) : (
    <p className="mt-6 text-muted">{words.noBody}</p>
  );

  return (
    <article className={`sheet ${TONE_CLASS[tone]} p-4 sm:p-[1.625rem]`}>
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
      <header className="mt-2 max-w-[46rem]">
        <h1 className="text-balance">{name}</h1>
        {summary && <p className="mt-3 max-w-measure text-lead">{summary}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-small text-muted">
          {tag && <Tag>{tag}</Tag>}
          <span>{t("guides.updated", { date: day(page.updatedAt) })}</span>
          {page.authors.length > 0 && <span>{t("guides.by", { names: page.authors.join(", ") })}</span>}
          <SharePage title={name} />
        </div>
      </header>

      {lead}
      <div
        className={
          showToc
            ? "lg:grid lg:grid-cols-[minmax(0,var(--measure))_16rem] lg:items-start lg:gap-12 lg:[--measure:36em]"
            : undefined
        }
      >
        {showToc && (
          <nav
            id="contents"
            aria-labelledby="toc-heading"
            className="panel mt-6 max-w-measure scroll-mt-20 lg:sticky lg:top-24 lg:order-last lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto"
          >
            <LeafHeading id="toc-heading" title={t("guides.contents")} tone={tone} className="mb-2" />
            <ol className="flex list-decimal flex-col pl-5 text-small">
              {toc.map((entry, index) => (
                <li key={`${entry.id}-${index}`}>
                  <a href={`#${entry.id}`} className="link inline-flex min-h-11 items-center lg:min-h-8">
                    {entry.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="min-w-0">
          {content}
          {showToc && (
            <a
              href="#contents"
              className="sticky bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+1.75rem)] z-20 mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-line-strong bg-paper px-4 font-display text-small font-extrabold text-ink shadow-[0_3px_0_var(--edge)] lg:hidden"
            >
              <ListOrdered aria-hidden className="size-4" strokeWidth={2.6} />
              {t("guides.contents")}
            </a>
          )}
        </div>
      </div>

      <footer className="mt-10 flex flex-wrap gap-x-5 gap-y-1 border-t-[3px] border-panel-edge pt-4 text-small">
        <span className="text-muted">{words.footer}</span>
        <Link href={`/contribute/edit?entry=${encodeURIComponent(page.id)}`} rel="nofollow" prefetch={false} className="link">
          {words.edit}
        </Link>
        <Link href={`/contribute/history?entry=${encodeURIComponent(page.id)}`} rel="nofollow" prefetch={false} className="link">
          {t("guides.history")}
        </Link>
      </footer>
    </article>
  );
}
