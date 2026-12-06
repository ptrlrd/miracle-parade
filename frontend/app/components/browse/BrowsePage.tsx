import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { listEntities } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import {
  buildBrowseData,
  DIRECTORIES,
  type BrowseContext,
  type DirectoryDef,
} from "@/lib/browse-config";
import { SEGMENT_KINDS, type RouteSegment } from "@/lib/entity-links";
import { ENTITY_KINDS, type Entity } from "@/types/game-data";
import { BrowseDirectory } from "./BrowseDirectory";
import type { BrowseData } from "./types";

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
  };
  const kinds = SEGMENT_KINDS[segment];
  const entities = kinds.flatMap((kind) => all.filter((entity) => entity.kind === kind));
  return buildBrowseData(DIRECTORIES[segment] as DirectoryDef<Entity>, entities, ctx);
}

export async function browseMetadata(segment: RouteSegment): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata(`/${segment}`, {
    title: t(`nav.${segment}`),
    description: t(`browse.directories.${segment}.intro`),
  });
}

export interface BrowsePageProps {
  segment: RouteSegment;
}

export async function BrowsePage({ segment }: BrowsePageProps) {
  const [t, data] = await Promise.all([getTranslations(), loadBrowseData(segment)]);
  return (
    <BrowseDirectory
      config={data.config}
      items={data.items}
      title={t(`nav.${segment}`)}
      intro={t(`browse.directories.${segment}.intro`)}
    />
  );
}
