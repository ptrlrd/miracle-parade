import { createTranslator } from "next-intl";
import { messagesFor } from "@/i18n/messages";
import { listEntities, type SearchGroup } from "@/lib/api";
import type { Locale } from "@/i18n/locales";
import { localize } from "@/lib/localize";
import { getDataTable, type DataCell } from "@/lib/data-tables";
import type { Item, Localized } from "@/types/game-data";

const SKIN_TABLE = "ranks-and-collectibles";
const SKIN_SECTION = "tool-skins";
const REWARD_TABLE = "omnidex";
const REWARD_SECTION = "collection-milestones";

export interface ToolSkinGroups {
  baseOf: ReadonlyMap<string, string>;
  skinsOf: ReadonlyMap<string, readonly string[]>;
}

export interface SkinReward {
  count: number;
  category: Localized;
}

export const NO_SKINS: ToolSkinGroups = { baseOf: new Map(), skinsOf: new Map() };

function englishName(cell: DataCell | undefined): string {
  if (typeof cell !== "object" || cell === null || Array.isArray(cell)) return "";
  return (cell.eng ?? "").trim().toLowerCase();
}

export function groupToolSkins(
  rows: readonly Record<string, DataCell>[],
  items: readonly Pick<Item, "id" | "name" | "category">[],
): ToolSkinGroups {
  const byName = new Map(items.map((item) => [(item.name.eng ?? "").trim().toLowerCase(), item]));
  const baseOf = new Map<string, string>();
  const skinsOf = new Map<string, string[]>();
  for (const row of rows) {
    const skin = byName.get(englishName(row.skin));
    const base = byName.get(englishName(row.tool));
    if (!skin || !base || skin.id === base.id || base.category !== "tool" || baseOf.has(skin.id)) continue;
    baseOf.set(skin.id, base.id);
    skinsOf.set(base.id, [...(skinsOf.get(base.id) ?? []), skin.id]);
  }
  return { baseOf, skinsOf };
}

export function skinRewards(rows: readonly Record<string, DataCell>[]): ReadonlyMap<string, SkinReward> {
  const found = new Map<string, SkinReward>();
  for (const row of rows) {
    const reward = Array.isArray(row.reward) ? row.reward : [];
    const category = row.category;
    if (typeof row.count !== "number" || typeof category !== "object" || category === null || Array.isArray(category)) {
      continue;
    }
    for (const item of reward) {
      const name = (item.name.eng ?? "").trim().toLowerCase();
      if (name && !found.has(name)) found.set(name, { count: row.count, category });
    }
  }
  return found;
}

export async function loadToolSkinGroups(items?: readonly Item[]): Promise<ToolSkinGroups> {
  const [table, all] = await Promise.all([
    getDataTable(SKIN_TABLE).catch(() => null),
    items ? Promise.resolve(items) : listEntities("item"),
  ]);
  const rows = table?.sections.find((section) => section.id === SKIN_SECTION)?.rows ?? [];
  return rows.length > 0 ? groupToolSkins(rows, all) : NO_SKINS;
}

export async function loadSkinRewards(): Promise<ReadonlyMap<string, SkinReward>> {
  const table = await getDataTable(REWARD_TABLE).catch(() => null);
  const rows = table?.sections.find((section) => section.id === REWARD_SECTION)?.rows ?? [];
  return skinRewards(rows);
}

export async function baseToolOf(entity: { id: string; kind: string }): Promise<Item | null> {
  if (entity.kind !== "item") return null;
  const items = await listEntities("item");
  const base = (await loadToolSkinGroups(items)).baseOf.get(entity.id);
  return items.find((item) => item.id === base) ?? null;
}

export async function labelSkinResults(groups: SearchGroup[], locale: Locale): Promise<SearchGroup[]> {
  if (!groups.some((group) => group.results.some((result) => result.kind === "item"))) return groups;
  const items = await listEntities("item");
  const skins = await loadToolSkinGroups(items);
  if (skins.baseOf.size === 0) return groups;
  const translate = createTranslator({ locale, messages: await messagesFor(locale) });
  const byId = new Map(items.map((item) => [item.id, item]));
  return groups.map((group) => ({
    ...group,
    results: group.results.map((result) => {
      const base = byId.get(skins.baseOf.get(result.id) ?? "");
      return base
        ? { ...result, description: translate("browse.skinOf", { name: localize(base.name, locale) }) }
        : result;
    }),
  }));
}
