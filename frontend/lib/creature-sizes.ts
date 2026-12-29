import type { Locale } from "@/i18n/locales";
import { englishName } from "@/lib/color-matrix";
import type { DataCell, DataItem } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export const INITIAL_BARS = 24;

export interface SizeRange {
  min: number;
  max: number;
}

export interface SizeRow {
  key: string;
  ref: string | null;
  label: string;
  icon: string | null;
  range: SizeRange | null;
}

function nameOf(cell: DataCell | undefined): Localized {
  if (typeof cell !== "object" || cell === null || Array.isArray(cell)) return {};
  return Object.fromEntries(Object.entries(cell).filter(([, value]) => typeof value === "string"));
}

function itemsOf(cell: DataCell | undefined): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function numberOf(cell: DataCell | undefined): number | null {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : null;
}

export function readSizeRows(
  rows: Record<string, DataCell>[],
  locale: Locale,
  iconOf: (ref: string) => string | null,
  refByName: (englishName: string) => string | null = () => null,
): SizeRow[] {
  const sizes: SizeRow[] = [];
  rows.forEach((row, at) => {
    const item = itemsOf(row.creature)[0];
    if (!item) return;
    const names = nameOf(item.name);
    const min = numberOf(row.min);
    const max = numberOf(row.max);
    const ref = typeof item.ref === "string" && item.ref ? item.ref : refByName(englishName(names));
    sizes.push({
      key: `${englishName(names) || item.ref || "row"}-${at}`,
      ref,
      label: localize(names, locale),
      icon: ref ? iconOf(ref) : null,
      range: min !== null && max !== null && max >= min ? { min, max } : null,
    });
  });
  return sizes;
}

export function sizeScale(rows: readonly SizeRow[]): number {
  return Math.max(1, ...rows.map((row) => row.range?.max ?? 0));
}

export function hasRecordedSize(rows: readonly SizeRow[]): boolean {
  return rows.some((row) => row.range !== null);
}

export interface SizeRank {
  rank: number;
  count: number;
}

export function sizeRank(rows: readonly SizeRow[], ref: string): SizeRank | null {
  const ranged = rows.filter((row) => row.range !== null);
  const own = ranged.find((row) => row.ref === ref);
  if (!own?.range || ranged.length < 2) return null;
  const larger = ranged.filter((row) => row.range && row.range.max > own.range!.max).length;
  return { rank: larger + 1, count: ranged.length };
}

export type SizeBand = "largest" | "average" | "smallest";

const END_SHARE = 1 / 5;

function nearEnd(beyond: number, behind: number, count: number): boolean {
  return beyond < count * END_SHARE && behind + 1 > count / 2;
}

export function sizeBand(rows: readonly SizeRow[], ref: string): SizeBand | null {
  const ranged = rows.filter((row) => row.range !== null);
  const own = ranged.find((row) => row.ref === ref);
  if (!own?.range || ranged.length < 2) return null;
  const larger = ranged.filter((row) => row.range && row.range.max > own.range!.max).length;
  const smaller = ranged.filter((row) => row.range && row.range.max < own.range!.max).length;
  if (nearEnd(larger, smaller, ranged.length)) return "largest";
  if (nearEnd(smaller, larger, ranged.length)) return "smallest";
  return "average";
}
