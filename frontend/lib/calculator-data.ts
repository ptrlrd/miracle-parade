import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { backendUrl } from "@/lib/backend";
import { buildCraftData, SHOP_CURRENCY, type CraftData } from "@/lib/crafting";
import { getDataTable, type DataCell, type DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { buildSellables, type Sellable } from "@/lib/profit";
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
  const table = await tableIfReachable("currencies");
  for (const section of table?.sections ?? []) {
    for (const row of section.rows) {
      const name = currencyName(row.name);
      if (name?.eng === SHOP_CURRENCY) return localize(name, locale) || null;
    }
  }
  return null;
}
