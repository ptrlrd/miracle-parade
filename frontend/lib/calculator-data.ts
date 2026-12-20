import { HTML_LANG, type Locale } from "@/i18n/locales";
import { getCalendar, getGuide, listEntities } from "@/lib/api";
import { backendUrl } from "@/lib/backend";
import { BANNER_GUIDE_SLUG, parseBanners, type Banner } from "@/lib/banners";
import { buildLevelDishes, groupByChefLevel, levelNotes, type ChefLevelGroup } from "@/lib/chef-levels";
import { buildCraftData, SHOP_CURRENCY, type CraftData } from "@/lib/crafting";
import { getDataTable, type DataCell, type DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { ARBOR_TABLE, buildArborData, type ArborData } from "@/lib/luca-arbor";
import { buildMarketCatalog, type MarketCatalog } from "@/lib/market-board";
import { buildSellables, type Sellable } from "@/lib/profit";
import { buildRecipeFinder, COOKING_TABLE, type RecipeFinderIndex } from "@/lib/recipe-finder";
import {
  buildCosts,
  buildPools,
  CURRENCIES_TABLE,
  POOLS_TABLE,
  type CallCosts,
  type CallPool,
} from "@/lib/starsea-call";
import type { Localized } from "@/types/game-data";

async function tableIfReachable(key: string): Promise<DataTable | null> {
  return backendUrl() ? getDataTable(key) : null;
}

export async function getSellables(locale: Locale): Promise<Sellable[]> {
  const [critters, crops, forage, furniture, recipes, cooking] = await Promise.all([
    listEntities("critter"),
    listEntities("crop"),
    listEntities("forage"),
    listEntities("furniture"),
    listEntities("recipe"),
    tableIfReachable("cooking"),
  ]);
  return buildSellables({ critters, crops, forage, furniture, recipes, cooking, locale });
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
  return {
    pools: buildPools(pools, locale),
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
  return buildRecipeFinder({
    recipes,
    entities: [...critters, ...crops, ...forage, ...furniture],
    cooking,
    locale,
  });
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
