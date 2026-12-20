import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { hasOwnMessage } from "@/i18n/messages";
import { absoluteUrl, GAME_NAME, jsonLd, localePath, pageMetadata } from "@/lib/seo";
import { firstListing } from "@/lib/browse-listing";
import { loadBrowseData } from "@/lib/browse-load";
import { sectionTitleKey, type RouteSegment } from "@/lib/entity-links";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { BrowseDirectory } from "./BrowseDirectory";
import { BrowseShell } from "./BrowseShell";
import { NameIndex } from "./NameIndex";
import { shownItems, unlistedItems } from "./name-index";

type DescriptionKey = "browse.metaDescriptions.gallery" | `browse.directories.${RouteSegment}.intro`;

async function descriptionKey(segment: RouteSegment, locale: Locale): Promise<DescriptionKey> {
  if (segment === "gallery" && (await hasOwnMessage(locale, "browse.metaDescriptions.gallery"))) {
    return "browse.metaDescriptions.gallery";
  }
  return `browse.directories.${segment}.intro`;
}

export async function browseMetadata(segment: RouteSegment): Promise<Metadata> {
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  return pageMetadata(`/${segment}`, {
    title: segment === "recipes" ? t("browse.metaTitles.recipes") : t(sectionTitleKey(segment)),
    description: t(await descriptionKey(segment, locale)),
  });
}

export interface BrowsePageProps {
  segment: RouteSegment;
  showcase?: ReactNode;
  showcaseOnly?: boolean;
}

export function BrowsePage(props: BrowsePageProps) {
  return (
    <Suspense fallback={<BrowseShell segment={props.segment} />}>
      <BrowseContent {...props} />
    </Suspense>
  );
}

async function BrowseContent({ segment, showcase, showcaseOnly = false }: BrowsePageProps) {
  const [t, locale] = await Promise.all([getTranslations(), getLocale() as Promise<Locale>]);
  const data = await loadBrowseData(segment, locale);
  const url = absoluteUrl(localePath(`/${segment}`, locale));
  const listing = firstListing(data, HTML_LANG[locale]);
  const shown = shownItems(listing);
  const foldedIn = (item: { href: string }) => item.href.includes("#");
  const pages = (shown.some(foldedIn) ? data.items : shown).filter((item) => !foldedIn(item));
  const unlisted = showcaseOnly ? [] : unlistedItems(data.items, listing).map(({ href, name }) => ({ href, name }));
  const listed = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url,
    url,
    name: `${t(sectionTitleKey(segment))} - ${GAME_NAME}`,
    description: t(await descriptionKey(segment, locale)),
    isPartOf: { "@type": "WebSite", name: t("site.name"), url: absoluteUrl("/") },
    about: { "@type": "VideoGame", name: GAME_NAME, publisher: "HoYoverse" },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: pages.length,
      itemListElement: pages.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(localePath(item.href, locale)),
      })),
    },
  };
  return (
    <PageMessages names={["browse", "recipeFinder"]}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(listed) }} />
      <BrowseDirectory
        listing={listing}
        indexUrl={`/browse-index/${segment}.${locale}.json`}
        title={t(sectionTitleKey(segment))}
        intro={t(`browse.directories.${segment}.intro`)}
        showcase={showcase}
        showcaseOnly={showcaseOnly}
      />
      <NameIndex locale={locale} title={t("browse.nameIndex", { count: unlisted.length })} items={unlisted} />
    </PageMessages>
  );
}
