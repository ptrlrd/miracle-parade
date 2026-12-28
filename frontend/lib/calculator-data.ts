import { HTML_LANG, type Locale } from "@/i18n/locales";
import { getCalendar, getGuide, listEntities, resolveRefs } from "@/lib/api";
import { backendGetRecent, backendUrl, deferDuringBuild, query } from "@/lib/backend";
import { BANNER_GUIDE_SLUG, parseBanners, type Banner } from "@/lib/banners";
import { buildLevelDishes, groupByChefLevel, levelNotes, type ChefLevelGroup } from "@/lib/chef-levels";
import { buildCraftData, SHOP_CURRENCY, type CraftData } from "@/lib/crafting";
import type { GameServer } from "@/lib/daily-reset";
import { getDataTable, type DataCell, type DataTable } from "@/lib/data-tables";
import type { MarketBoardData } from "@/lib/editor-api";
import { localize } from "@/lib/localize";
import { ARBOR_TABLE, buildArborData, type ArborData } from "@/lib/luca-arbor";
import { buildMarketCatalog, type MarketCatalog } from "@/lib/market-board";
import { buildPieceFacts, type PieceFacts } from "@/lib/piece-facts";
import { buildRecipeFinder, COOKING_TABLE, type RecipeFinderIndex } from "@/lib/recipe-finder";
import {
  buildCosts,
  buildPools,
  CURRENCIES_TABLE,
  POOLS_TABLE,
  type CallCosts,
  type CallPool,
} from "@/lib/starsea-call";
import type { EntityKind, Localized } from "@/types/game-data";

async function tableIfReachable(key: string): Promise<DataTable | null> {
  return backendUrl() ? getDataTable(key) : null;
}

export async function getCraftData(locale: Locale): Promise<CraftData> {
  const [recipes, critters, crops, forage, furniture, shops, furnitureSets] = await Promise.all([
    listEntities("recipe"),
    listEntities("critter"),
    listEntities("crop"),
    listEntities("forage"),
    listEntities("furniture"),
    tableIfReachable("shops"),
    tableIfReachable("furniture-sets"),
  ]);
  return buildCraftData({
    recipes,
    entities: [...critters, ...crops, ...forage, ...furniture],
    shops,
    furnitureSets,
    locale,
  });
}

export async function getPieceFacts(locale: Locale): Promise<PieceFacts> {
  const [recipes, critters, crops, forage, furniture, items, shops, shopTable] = await Promise.all([
    listEntities("recipe"),
    listEntities("critter"),
    listEntities("crop"),
    listEntities("forage"),
    listEntities("furniture"),
    listEntities("item"),
    listEntities("shop"),
    tableIfReachable("shops"),
  ]);
  return buildPieceFacts({
    recipes,
    materials: critters,
    pieces: [...furniture, ...crops, ...forage, ...items],
    shops,
    shopTable,
    locale,
  });
}

function currencyName(cell: DataCell): Localized | undefined {
  if (Array.isArray(cell)) return cell[0]?.name;
  return typeof cell === "object" && cell !== null ? cell : undefined;
}

export async function getShopCurrencyName(locale: Locale): Promise<string | null> {
  const table = await tableIfReachable(CURRENCIES_TABLE);
  for (const section of table?.sections ?? []) {
    for (const row of section.rows) {
      const name = currencyName(row.name);
      if (name?.eng === SHOP_CURRENCY) return localize(name, locale) || null;
    }
  }
  return null;
}

export async function getStarseaCallData(
  locale: Locale,
): Promise<{ pools: CallPool[]; costs: CallCosts; banners: Banner[] }> {
  const [pools, currencies, guide] = await Promise.all([
    tableIfReachable(POOLS_TABLE),
    tableIfReachable(CURRENCIES_TABLE),
    getGuide(BANNER_GUIDE_SLUG),
  ]);
  const built = buildPools(pools, locale);
  const refs = [
    ...new Set(built.flatMap((pool) => [...pool.pieces, ...pool.exchange].map((piece) => piece.key))),
  ].filter(
    (key) => !key.startsWith("name:"),
  );
  const found = await resolveRefs(refs.map((id) => ({ kind: id.split(".")[0] as EntityKind, id })));
  const icons = new Map(found.flatMap((entity) => (entity.icon ? [[entity.id, entity.icon] as const] : [])));
  return {
    pools: built.map((pool) => ({
      ...pool,
      pieces: pool.pieces.map((piece) => {
        const icon = icons.get(piece.key);
        return icon ? { ...piece, icon } : piece;
      }),
      exchange: pool.exchange.map((item) => {
        const icon = icons.get(item.key);
        return icon ? { ...item, icon } : item;
      }),
    })),
    costs: buildCosts(currencies, locale),
    banners: parseBanners(guide?.notes?.eng ?? ""),
  };
}

export async function getMarketCatalog(locale: Locale): Promise<MarketCatalog> {
  const [grownCrops, forage, furniture, clothing, shops, crops, calendar] = await Promise.all([
    listEntities("crop"),
    listEntities("forage"),
    listEntities("furniture"),
    listEntities("clothing"),
    tableIfReachable("shops"),
    tableIfReachable("greenmarket-crops"),
    getCalendar(),
  ]);
  return buildMarketCatalog({
    crops,
    grown: [...grownCrops, ...forage],
    stocked: [...furniture, ...clothing],
    shops,
    wanted: calendar?.market,
    locale,
  });
}

export async function getMarketCrops(server: GameServer, locale: Locale): Promise<MarketBoardData | null> {
  if (!backendUrl()) return null;
  await deferDuringBuild();
  try {
    return await backendGetRecent<MarketBoardData>(
      `/api/editor/market/board${query({ server, langs: locale, shopLimit: 0 })}`,
    );
  } catch {
    return null;
  }
}

export async function getArborData(locale: Locale): Promise<ArborData> {
  return buildArborData(await tableIfReachable(ARBOR_TABLE), locale);
}

export async function getRecipeFinderData(locale: Locale): Promise<RecipeFinderIndex> {
  const [recipes, critters, crops, forage, furniture, cooking] = await Promise.all([
    listEntities("recipe"),
    listEntities("critter"),
    listEntities("crop"),
    listEntities("forage"),
    listEntities("furniture"),
    tableIfReachable(COOKING_TABLE),
  ]);
  return buildRecipeFinder({ recipes, entities: [...critters, ...crops, ...forage, ...furniture], cooking, locale });
}

export async function getChefLevelGroups(locale: Locale): Promise<ChefLevelGroup[]> {
  const [recipes, critters, crops, forage, cooking] = await Promise.all([
    listEntities("recipe"),
    listEntities("critter"),
    listEntities("crop"),
    listEntities("forage"),
    tableIfReachable(COOKING_TABLE),
  ]);
  const dishes = buildLevelDishes({ recipes, entities: [...critters, ...crops, ...forage], cooking, locale });
  const collator = new Intl.Collator(HTML_LANG[locale], { sensitivity: "base" });
  return groupByChefLevel(dishes, levelNotes(cooking, locale), collator.compare);
}
