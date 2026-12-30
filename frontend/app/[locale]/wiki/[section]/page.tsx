import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { PACIFIC_ZONE } from "@/lib/pacific";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { PageSkeleton } from "@/app/components/shell/PageSkeleton";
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

export const unstable_paramMatching = { section: "blocking" };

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
    <>
      <PageBand
        crumb={{ href: COMMUNITY_ROOT, label: t("nav.wiki") }}
        title={name}
        lead={t("wiki.sectionLead", { section: name })}
        actions={
          <Link href="/contribute/new" className={buttonClasses()}>
            {t("wiki.add")}
          </Link>
        }
      />
      <PageBody>
      <PageList
        pages={pages.map((page) => ({
          id: page.id,
          href: communityPageHref(section, page.slug),
          name: localize(page.name, locale),
          description: localize(page.description, locale),
          updated: t("guides.updated", {
            date: format.dateTime(new Date(page.updatedAt), {
              dateStyle: "medium",
              timeZone: PACIFIC_ZONE,
            }),
          }),
        }))}
        words={{ search: t("wiki.search"), noMatches: t("wiki.noMatches") }}
      />

      <p className="flex flex-wrap items-center gap-2 text-small text-muted">
        <Tag>{t("guides.communityTag")}</Tag>
        {t("wiki.note")}
      </p>
      </PageBody>
    </>
  );
}

export default function CommunitySectionPage(props: Props) {
  return (
    <ContentBoundary fallback={<PageSkeleton />}>
      <Section {...props} />
    </ContentBoundary>
  );
}
