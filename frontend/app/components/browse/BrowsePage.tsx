import type { ReactNode } from "react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { absoluteUrl, GAME_NAME, jsonLd, localePath, pageMetadata } from "@/lib/seo";
import { firstListing } from "@/lib/browse-listing";
import { loadBrowseData } from "@/lib/browse-load";
import { sectionTitleKey, type RouteSegment } from "@/lib/entity-links";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { BrowseDirectory } from "./BrowseDirectory";

export async function browseMetadata(segment: RouteSegment): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata(`/${segment}`, {
    title: segment === "recipes" ? t("browse.metaTitles.recipes") : t(sectionTitleKey(segment)),
    description: segment === "gallery" ? t("browse.metaDescriptions.gallery") : t(`browse.directories.${segment}.intro`),
  });
}

const LISTED = 100;

export interface BrowsePageProps {
  segment: RouteSegment;
  showcase?: ReactNode;
  showcaseOnly?: boolean;
}

export async function BrowsePage({ segment, showcase, showcaseOnly = false }: BrowsePageProps) {
  const [t, locale] = await Promise.all([getTranslations(), getLocale() as Promise<Locale>]);
  const data = await loadBrowseData(segment, locale);
  const url = absoluteUrl(localePath(`/${segment}`, locale));
  const listed = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url,
    url,
    name: `${t(sectionTitleKey(segment))} - ${GAME_NAME}`,
    description: segment === "gallery" ? t("browse.metaDescriptions.gallery") : t(`browse.directories.${segment}.intro`),
    isPartOf: { "@type": "WebSite", name: t("site.name"), url: absoluteUrl("/") },
    about: { "@type": "VideoGame", name: GAME_NAME, publisher: "HoYoverse" },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: data.items.length,
      itemListElement: data.items.slice(0, LISTED).map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: absoluteUrl(localePath(item.href, locale)),
      })),
    },
  };
  return (
    <PageMessages names={["browse", "recipeFinder"]}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(listed) }} />
      <BrowseDirectory
        listing={firstListing(data, HTML_LANG[locale])}
        indexUrl={`/browse-index/${segment}.${locale}.json`}
        title={t(sectionTitleKey(segment))}
        intro={t(`browse.directories.${segment}.intro`)}
        showcase={showcase}
        showcaseOnly={showcaseOnly}
      />
    </PageMessages>
  );
}
