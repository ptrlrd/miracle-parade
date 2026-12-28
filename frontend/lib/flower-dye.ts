import type { DataCell, DataMention, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Locale, Localized } from "@/types/game-data";

export const HAIR_DYE_TABLE = "hair-dye";
const COUNTS_SECTION = "flowers";
const PAIRS_SECTION = "combinations";
const RULES_SECTION = "rules";
const COST = /(\d+) Common, (\d+) Uncommon, (\d+) Rare or (\d+) Stellar/;

export interface DyeColor {
  key: string;
  name: string;
}

export interface FlowerDye {
  tier: { key: string; name: string };
  color: DyeColor;
  results: { partner: DyeColor; dye: DyeColor }[];
}

export type DyeCost = Record<"common" | "uncommon" | "rare" | "stellar", string>;

const words = (cell: DataCell): Localized =>
  typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : {};

export function flowerDye(mentions: readonly DataMention[], locale: Locale): FlowerDye | null {
  const rowsOf = (id: string) =>
    mentions.filter((mention) => mention.key === HAIR_DYE_TABLE && mention.section.id === id).flatMap((mention) => mention.rows);
  const color = (cell: DataCell): DyeColor => ({ key: words(cell).eng ?? "", name: localize(words(cell), locale) });
  const own = rowsOf(COUNTS_SECTION)[0];
  const results = rowsOf(PAIRS_SECTION);
  if (!own || results.length === 0) return null;
  const counts = color(own.countsAs);
  return {
    tier: color(own.tier),
    color: counts,
    results: results.map((row) => {
      const [a, b] = [color(row.flowerA), color(row.flowerB)];
      return { partner: a.key === counts.key ? b : a, dye: color(row.dye) };
    }),
  };
}

export function dyeCost(table: DataTable | null | undefined): DyeCost | null {
  const rows = table?.sections.find((section) => section.id === RULES_SECTION)?.rows ?? [];
  const found = rows.map((row) => COST.exec(words(row.value).eng ?? "")).find(Boolean);
  return found ? { common: found[1], uncommon: found[2], rare: found[3], stellar: found[4] } : null;
}
