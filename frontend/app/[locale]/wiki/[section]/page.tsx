import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { PageList } from "@/app/components/wiki/PageList";
import { buttonClasses, Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listCommunityPages, listCommunitySections } from "@/lib/api";
import { COMMUNITY_ROOT, communityPageHref, communitySectionHref } from "@/lib/community";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { buildTimeSlugs } from "@/lib/site";

type Props = { params: Promise<{ locale: string; section: string }> };

export function generateStaticParams() {
  return buildTimeSlugs("section");
}

async function sectionNameFor(slug: string, typed: string): Promise<string> {
  const listed = (await listCommunitySections()).find((section) => section.slug === slug);
  return listed?.name ?? typed;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  const pages = await listCommunityPages(section);
  if (pages.length === 0) return {};
  const [t, name] = await Promise.all([
    getTranslations(),
    sectionNameFor(section, pages[0].section),
  ]);
  return pageMetadata(communitySectionHref(section), {
    title: name,
    description: t("wiki.sectionLead", { section: name }),
  });
}

async function Section({ params }: Props) {
  const { section } = await params;
  const pages = await listCommunityPages(section);
  if (pages.length === 0) notFound();
  const [t, format, locale, name] = await Promise.all([
    getTranslations(),
    getSiteFormatter(),
    getLocale() as Promise<Locale>,
    sectionNameFor(section, pages[0].section),
  ]);
  return (
    <div className="sheet p-4 sm:p-[1.625rem]">
      <p className="text-small">
        <Link href={COMMUNITY_ROOT} className="link">
          {t("nav.wiki")}
        </Link>
      </p>
      <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-measure">
          <h1 className="break-words">{name}</h1>
          <p className="mt-3 text-lead">{t("wiki.sectionLead", { section: name })}</p>
        </div>
        <Link href="/contribute/new" className={buttonClasses()}>
          {t("wiki.add")}
        </Link>
      </header>

      <PageList
        pages={pages.map((page) => ({
          id: page.id,
          href: communityPageHref(section, page.slug),
          name: localize(page.name, locale),
          description: localize(page.description, locale),
          updated: t("guides.updated", {
            date: format.dateTime(new Date(page.updatedAt), {
              dateStyle: "medium",
              timeZone: "UTC",
            }),
          }),
        }))}
        words={{ search: t("wiki.search"), noMatches: t("wiki.noMatches") }}
      />

      <p className="mt-8 flex flex-wrap items-center gap-2 text-small text-muted">
        <Tag>{t("guides.communityTag")}</Tag>
        {t("wiki.note")}
      </p>
    </div>
  );
}

export default function CommunitySectionPage(props: Props) {
  return (
    <div className="container-page pt-5 sm:pt-8">
      <Suspense fallback={<div className="sheet h-96 p-4 motion-safe:animate-pulse" aria-hidden />}>
        <Section {...props} />
      </Suspense>
    </div>
  );
}
