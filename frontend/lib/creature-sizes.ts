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
): SizeRow[] {
  const sizes: SizeRow[] = [];
  rows.forEach((row, at) => {
    const item = itemsOf(row.creature)[0];
    if (!item) return;
    const names = nameOf(item.name);
    const min = numberOf(row.min);
    const max = numberOf(row.max);
    sizes.push({
      key: `${englishName(names) || item.ref || "row"}-${at}`,
      label: localize(names, locale),
      icon: typeof item.ref === "string" && item.ref ? iconOf(item.ref) : null,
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
