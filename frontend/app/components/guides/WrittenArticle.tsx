import type { Metadata } from "next";
import { PACIFIC_ZONE } from "@/lib/pacific";
import { Hyphenated } from "@/app/components/ui/Hyphenated";
import { JumpRow } from "@/app/components/ui/JumpRow";
import { JumpSpy } from "@/app/components/ui/JumpSpy";
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { Markdown, Tag, TONE_CLASS, type LeafTone } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { QaFilter } from "./QaFilter";
import type { Locale } from "@/i18n/locales";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { localize } from "@/lib/localize";
import { robotsFor, UNINDEXED_PAGES } from "@/lib/index-policy";
import { faqPageData, plainText, splitFaq, splitOpening, splitQa, tableOfContents } from "@/lib/markdown";
import type { FaqItem, FaqSection, QaSplit, TocEntry } from "@/lib/markdown";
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

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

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
    ...(UNINDEXED_PAGES.includes(href) ? { robots: robotsFor(href, locale) } : {}),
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

function Opened({ markdown, slot }: { markdown: string; slot?: ReactNode }) {
  if (!slot) return markdown ? <Markdown className="prose-wide mt-6">{markdown}</Markdown> : null;
  const { opening, rest } = splitOpening(markdown);
  return (
    <>
      {opening && <Markdown className="prose-wide mt-6">{opening}</Markdown>}
      {slot}
      {rest && <Markdown className="prose-wide mt-8">{rest}</Markdown>}
    </>
  );
}

function QaBlock({ qa, filter, afterOpening }: { qa: QaSplit; filter: ReactNode; afterOpening?: ReactNode }) {
  return (
    <>
      <Opened markdown={qa.before} slot={afterOpening} />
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
  afterOpening,
  appendix,
  tone = "starsea",
  trimBody,
  foldQuestions = true,
}: {
  page: WrittenPage;
  href: string;
  trail: Crumb[];
  tag?: string | null;
  words: { noBody: string; footer: string; edit: string };
  heading?: string;
  lead?: ReactNode;
  afterOpening?: ReactNode;
  appendix?: { toc: TocEntry[]; node: ReactNode } | null;
  tone?: LeafTone;
  trimBody?: (markdown: string) => string;
  foldQuestions?: boolean;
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
  const toc = [...tableOfContents(body), ...(appendix?.toc ?? [])];
  const { before, faq, after } = splitFaq(body);
  const qa = faq || !foldQuestions ? null : splitQa(body);
  const qaTotal = qa?.sections.reduce((sum, section) => sum + section.items.length, 0) ?? 0;
  const faqItems = faq?.items ?? qa?.sections.flatMap((section) => section.items) ?? [];
  const showToc = toc.length > 2;
  const day = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "long", timeZone: DATE_ONLY.test(iso) ? "UTC" : PACIFIC_ZONE });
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
      afterOpening={afterOpening}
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
      <Opened markdown={before} slot={afterOpening} />
      <FaqBlock faq={faq} />
      {after && <Markdown className="prose-wide mt-8">{after}</Markdown>}
    </>
  ) : body ? (
    <Opened markdown={body} slot={afterOpening} />
  ) : (
    <p className="mt-6 text-muted">{words.noBody}</p>
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />
      <div className={cn("band-night", TONE_CLASS[tone])}>
        <div className="container-page pt-1 pb-6 sm:pb-7">
          <nav aria-label={t("detail.breadcrumb")} className="text-small text-muted">
            <ol className="flex flex-wrap items-center gap-x-2">
              {trail.map((crumb, index) => {
                const last = index === trail.length - 1;
                return (
                  <li key={crumb.path} className={cn("flex items-center gap-x-2", !last && "max-sm:hidden")}>
                    {index > 0 && (
                      <span aria-hidden className="max-sm:hidden">
                        /
                      </span>
                    )}
                    <Link
                      href={crumb.path}
                      className={cn(
                        "inline-flex min-h-11 items-center font-semibold no-underline hover:underline",
                        last && "max-sm:before:mr-2 max-sm:before:text-[1.5rem] max-sm:before:leading-none max-sm:before:content-['‹']",
                      )}
                    >
                      {crumb.name}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </nav>
          <header className="mt-1">
            <h1 className="max-w-[60rem] text-balance md:text-[clamp(2rem,3.6vw,2.75rem)] md:leading-[1.12]"><Hyphenated>{name}</Hyphenated></h1>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
              {summary && <p className="max-w-[44rem] flex-1 basis-80 text-small text-muted sm:text-base">{summary}</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-small text-muted">
                {tag && <Tag>{tag}</Tag>}
                <span>{t("guides.updated", { date: day(page.updatedAt) })}</span>
                {page.authors.length > 0 && <span>{t("guides.by", { names: page.authors.join(", ") })}</span>}
                <SharePage title={name} />
              </div>
            </div>
          </header>
        </div>
      </div>
      <div className={cn("container-page", TONE_CLASS[tone])}>
        <article
          className={cn(
            "pb-10 lg:[--measure:45em]",
            showToc
              ? "xl:grid xl:grid-cols-[minmax(0,1fr)_clamp(16rem,24%,20rem)] xl:gap-x-16"
              : "mx-auto max-w-[56rem]",
          )}
        >
          {showToc && (
            <>
              <JumpRow
                label={t("guides.contents")}
                chips={toc.map((entry) => ({ id: entry.id, label: entry.title }))}
                className="xl:hidden"
              />
              <nav
                id="contents"
                aria-labelledby="toc-heading"
                className="guide-toc hidden xl:sticky xl:top-[calc(var(--spacing-header)+1rem)] xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:mt-6 xl:block xl:max-h-[calc(100svh-var(--spacing-header)-2rem)] xl:self-start xl:overflow-y-auto"
              >
                <h2 id="toc-heading" className="mb-3 text-headline">
                  {t("guides.contents")}
                </h2>
                <ol className="flex flex-col">
                  {toc.map((entry, index) => (
                    <li key={`${entry.id}-${index}`} className="shrink-0">
                      <a href={`#${entry.id}`}>{entry.title}</a>
                    </li>
                  ))}
                </ol>
                <JumpSpy ids={toc.map((entry) => entry.id)} />
              </nav>
            </>
          )}

          {lead && <div className="min-w-0 pt-6 xl:col-start-1 xl:row-start-1">{lead}</div>}
          <div className="min-w-0 xl:col-start-1 xl:row-start-2">
            {content}
            {appendix?.node}
          </div>

          <footer className="mt-10 flex flex-wrap gap-x-5 gap-y-1 border-t border-line-strong pt-4 text-small xl:col-span-full xl:row-start-3">
            <span className="text-muted">{words.footer}</span>
            <Link href={`/contribute/edit?entry=${encodeURIComponent(page.id)}`} rel="nofollow" prefetch={false} className="link inline-flex min-h-11 items-center sm:min-h-0">
              {words.edit}
            </Link>
            <Link href={`/contribute/history?entry=${encodeURIComponent(page.id)}`} rel="nofollow" prefetch={false} className="link inline-flex min-h-11 items-center sm:min-h-0">
              {t("guides.history")}
            </Link>
          </footer>
        </article>
      </div>
    </>
  );
}
