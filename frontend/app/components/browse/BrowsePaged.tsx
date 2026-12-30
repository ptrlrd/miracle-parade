import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { PageMessages } from "@/app/components/shell/PageMessages";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { SECTION_CLASS } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { slicePage, toTile } from "@/lib/browse-listing";
import { loadBrowseData } from "@/lib/browse-load";
import { sectionTitleKey, type RouteSegment } from "@/lib/entity-links";
import { pageMetadata } from "@/lib/seo";
import { BrowsePager } from "./BrowsePager";
import { BrowseShell } from "./BrowseShell";
import { PagedGrid } from "./PagedGrid";

type Params = Promise<{ locale: string; n: string }>;

function pageNumber(raw: string): number | null {
  return /^[1-9]\d{0,3}$/.test(raw) ? Number(raw) : null;
}

export async function pagedMetadata(segment: RouteSegment, params: Params): Promise<Metadata> {
  const { n } = await params;
  const page = pageNumber(n);
  if (page === null) return {};
  const t = await getTranslations();
  return pageMetadata(`/${segment}/page/${page}`, {
    title: t("browse.paging.title", { name: t(sectionTitleKey(segment)), page }),
    description: t(`browse.directories.${segment}.intro`),
  });
}

async function PagedContent({ segment, params }: { segment: RouteSegment; params: Params }) {
  const { n } = await params;
  const page = pageNumber(n);
  if (page === null || page < 2) notFound();
  const [t, locale] = await Promise.all([getTranslations(), getLocale() as Promise<Locale>]);
  const data = await loadBrowseData(segment, locale);
  const { cards, pages } = slicePage(data, HTML_LANG[locale], page);
  if (page > pages) notFound();
  const name = t(sectionTitleKey(segment));
  return (
    <PageMessages names={["browse", "recipeFinder", "cookList", "isletChests"]}>
      <PageBand
        tone={SECTION_CLASS[segment]}
        title={t("browse.paging.heading", { name, page })}
        lead={
          <>
            {t("browse.paging.lead", { page, pages })}{" "}
            <Link href={`/${segment}`} className="link">
              {t("browse.paging.back", { name })}
            </Link>
          </>
        }
      />
      <PageBody>
        <PagedGrid cards={cards.map((card) => toTile(card, data.config))} config={data.config} />
        <BrowsePager segment={segment} current={page} pages={pages} />
      </PageBody>
    </PageMessages>
  );
}

export function BrowsePaged({ segment, params }: { segment: RouteSegment; params: Params }) {
  return (
    <ContentBoundary fallback={<BrowseShell segment={segment} />}>
      <PagedContent segment={segment} params={params} />
    </ContentBoundary>
  );
}
