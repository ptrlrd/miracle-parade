import { createTranslator } from "next-intl";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/locales";
import { hasOwnMessage, messagesFor } from "@/i18n/messages";
import { listEntitiesFor } from "@/lib/api";
import { buildBrowseData, DIRECTORIES, type BrowseContext, type DirectoryDef } from "@/lib/browse-config";
import { getDataTable } from "@/lib/data-tables";
import { tagDictionary } from "@/lib/tags";
import { doughPrices } from "@/lib/shop-listing";
import { shopShelves, stockSummary, type StockSummary } from "@/lib/shop-stock";
import { itemFacts } from "@/lib/item-cards";
import { isletZones, withIsletRows } from "@/lib/islets";
import { npcRoles } from "@/lib/npc-roles";
import { loadToolSkinGroups } from "@/lib/tool-skins";
import { buildDishListing } from "@/lib/dish-listing";
import { BROWSE_KINDS, listedIn, ROUTE_SEGMENTS, type RouteSegment } from "@/lib/entity-links";
import type { BrowseData } from "@/app/components/browse/types";
import { ENTITY_KINDS, type Entity, type Item, type Recipe } from "@/types/game-data";

export function isBrowseSegment(value: string): value is RouteSegment {
  return (ROUTE_SEGMENTS as readonly string[]).includes(value);
}

const ISLETS_TABLE = "islets";
const INDEX_FILE = /^([a-z-]{3,20})\.([a-z]{3})\.json$/;

export function parseIndexFile(file: string): { segment: RouteSegment; locale: Locale } | null {
  const match = INDEX_FILE.exec(file);
  if (!match || !isBrowseSegment(match[1]) || !isLocale(match[2])) return null;
  return { segment: match[1], locale: match[2] };
}

export async function loadBrowseData(segment: RouteSegment, locale: Locale): Promise<BrowseData> {
  const [messages, lists, shops, tags] = await Promise.all([
    messagesFor(locale),
    Promise.all(ENTITY_KINDS.map((kind) => listEntitiesFor(kind, locale))),
    segment === "items" || segment === "shops" ? getDataTable("shops") : Promise.resolve(null),
    segment === "clothing" || segment === "furniture" ? tagDictionary() : Promise.resolve(undefined),
  ]);
  const translate = createTranslator({ locale, messages });
  const listed: Entity[] = lists.flat();
  const isletTable = segment === "islets" ? await getDataTable(ISLETS_TABLE) : null;
  const all = segment === "islets" ? withIsletRows(listed, isletTable) : listed;
  const zones = isletZones(isletTable);
  const furniture = new Set(all.flatMap((entity) => (entity.kind === "furniture" ? [entity.slug] : [])));
  const byId = new Map(all.map((entity) => [entity.id, entity]));
  const toolSkins =
    segment === "items"
      ? await loadToolSkinGroups(all.filter((entity): entity is Item => entity.kind === "item"))
      : undefined;
  const ctx: BrowseContext = {
    locale,
    ...((await hasOwnMessage(locale, "detail.islet.meet")) ? {} : { meetLocale: DEFAULT_LOCALE }),
    t: translate as unknown as BrowseContext["t"],
    ...(zones ? { isletZones: zones } : {}),
    ...(segment === "npcs" ? { npcRole: await npcRoles(locale) } : {}),
    all,
    hasFurniture: (slug) => furniture.has(slug),
    ...(tags ? { tags } : {}),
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
    ...(segment === "items" ? {
          shopPrices: doughPrices(shops, locale),
          toolSkins,
          itemFacts: itemFacts(
            all.filter((entity): entity is Item => entity.kind === "item"),
            all.filter((entity) => entity.kind === "crop" || entity.kind === "forage"),
            shops,
            locale,
            (await hasOwnMessage(locale, "browse.itemGrows")) ? locale : DEFAULT_LOCALE,
          ),
        } : {}),
    ...(segment === "shops"
      ? {
          shopStock: new Map<string, StockSummary>(
            all.flatMap((entity) =>
              entity.kind === "shop" && entity.stock
                ? [[entity.id, stockSummary(shopShelves(shops, entity.stock), locale)] as const]
                : [],
            ),
          ),
        }
      : {}),
  };
  const entities = BROWSE_KINDS[segment].flatMap((kind) =>
    all.filter((entity) => entity.kind === kind && listedIn(segment, entity)),
  );
  return buildBrowseData(DIRECTORIES[segment] as DirectoryDef<Entity>, entities, ctx);
}
