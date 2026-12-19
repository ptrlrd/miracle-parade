import { createTranslator } from "next-intl";
import { isLocale, type Locale } from "@/i18n/locales";
import { messagesFor } from "@/i18n/messages";
import { listEntitiesFor } from "@/lib/api";
import { buildBrowseData, DIRECTORIES, type BrowseContext, type DirectoryDef } from "@/lib/browse-config";
import { getDataTable } from "@/lib/data-tables";
import { doughPrices } from "@/lib/shop-listing";
import { buildDishListing } from "@/lib/dish-listing";
import { BROWSE_KINDS, listedIn, ROUTE_SEGMENTS, type RouteSegment } from "@/lib/entity-links";
import type { BrowseData } from "@/app/components/browse/types";
import { ENTITY_KINDS, type Entity, type Recipe } from "@/types/game-data";

export function isBrowseSegment(value: string): value is RouteSegment {
  return (ROUTE_SEGMENTS as readonly string[]).includes(value);
}

const INDEX_FILE = /^([a-z-]{3,20})\.([a-z]{3})\.json$/;

export function parseIndexFile(file: string): { segment: RouteSegment; locale: Locale } | null {
  const match = INDEX_FILE.exec(file);
  if (!match || !isBrowseSegment(match[1]) || !isLocale(match[2])) return null;
  return { segment: match[1], locale: match[2] };
}

export async function loadBrowseData(segment: RouteSegment, locale: Locale): Promise<BrowseData> {
  const [messages, lists, shops] = await Promise.all([
    messagesFor(locale),
    Promise.all(ENTITY_KINDS.map((kind) => listEntitiesFor(kind, locale))),
    segment === "items" ? getDataTable("shops") : Promise.resolve(null),
  ]);
  const translate = createTranslator({ locale, messages });
  const all: Entity[] = lists.flat();
  const byId = new Map(all.map((entity) => [entity.id, entity]));
  const ctx: BrowseContext = {
    locale,
    t: translate as unknown as BrowseContext["t"],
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
    ...(segment === "items" ? { shopPrices: doughPrices(shops, locale) } : {}),
  };
  const entities = BROWSE_KINDS[segment].flatMap((kind) =>
    all.filter((entity) => entity.kind === kind && listedIn(segment, entity)),
  );
  return buildBrowseData(DIRECTORIES[segment] as DirectoryDef<Entity>, entities, ctx);
}
