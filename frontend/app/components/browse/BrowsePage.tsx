import type { ReactNode } from "react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { absoluteUrl, GAME_NAME, jsonLd, localePath, pageMetadata } from "@/lib/seo";
import {
  buildBrowseData,
  DIRECTORIES,
  type BrowseContext,
  type DirectoryDef,
} from "@/lib/browse-config";
import { BROWSE_KINDS, listedIn, sectionTitleKey, type RouteSegment } from "@/lib/entity-links";
import { buildDishListing } from "@/lib/dish-listing";
import { ENTITY_KINDS, type Entity, type Recipe } from "@/types/game-data";
import { BrowseDirectory } from "./BrowseDirectory";
import type { BrowseData } from "./types";
import { PageMessages } from "@/app/components/shell/PageMessages";

export async function loadBrowseData(segment: RouteSegment): Promise<BrowseData> {
  const [locale, t, lists] = await Promise.all([
    getLocale(),
    getTranslations(),
    Promise.all(ENTITY_KINDS.map((kind) => listEntities(kind))),
  ]);
  const all: Entity[] = lists.flat();
  const byId = new Map(all.map((entity) => [entity.id, entity]));
  const ctx: BrowseContext = {
    locale,
    t,
    all,
    get: (ref) => {
      const entity = byId.get(ref.id);
      return entity?.kind === ref.kind ? entity : undefined;
    },
    ...(segment === "recipes"
      ? {
          dishes: buildDishListing({
            recipes: all.filter((entity): entity is Recipe => entity.kind === "recipe"),
            entities: all,
            locale,
          }),
        }
      : {}),
  };
  const kinds = BROWSE_KINDS[segment];
  const entities = kinds.flatMap((kind) =>
    all.filter((entity) => entity.kind === kind && listedIn(segment, entity)),
  );
  return buildBrowseData(DIRECTORIES[segment] as DirectoryDef<Entity>, entities, ctx);
}

export async function browseMetadata(segment: RouteSegment): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata(`/${segment}`, {
    title: segment === "recipes" ? t("browse.metaTitles.recipes") : t(sectionTitleKey(segment)),
    description: t(`browse.directories.${segment}.intro`),
  });
}

const LISTED = 100;

export interface BrowsePageProps {
  segment: RouteSegment;
  showcase?: ReactNode;
  showcaseOnly?: boolean;
}

export async function BrowsePage({ segment, showcase, showcaseOnly = false }: BrowsePageProps) {
  const [t, locale, data] = await Promise.all([
    getTranslations(),
    getLocale() as Promise<Locale>,
    loadBrowseData(segment),
  ]);
  const url = absoluteUrl(localePath(`/${segment}`, locale));
  const listed = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url,
    url,
    name: `${t(sectionTitleKey(segment))} - ${GAME_NAME}`,
    description: t(`browse.directories.${segment}.intro`),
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
        config={data.config}
        items={data.items}
        title={t(sectionTitleKey(segment))}
        intro={t(`browse.directories.${segment}.intro`)}
        showcase={showcase}
        showcaseOnly={showcaseOnly}
      />
    </PageMessages>
  );
}
