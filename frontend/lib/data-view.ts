import type { Locale } from "@/i18n/locales";
import type { DataCell, DataColumn, DataItem } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import type { Entity, Localized } from "@/types/game-data";

export interface ShownItem {
  name: string;
  qty?: number;
  href?: string;
  icon?: string;
}

export type ShownCell = string | number | ShownItem[] | null;

export interface ShownColumn {
  key: string;
  label: string;
  type: "text" | "number" | "items";
}

const AMOUNT_COLUMNS: ReadonlySet<string> = new Set(["qty", "amount"]);

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

export function rowRefs(rows: Record<string, DataCell>[]): string[] {
  const refs = new Set<string>();
  for (const row of rows) {
    for (const cell of Object.values(row)) {
      if (!Array.isArray(cell)) continue;
      for (const item of cell) if (item.ref) refs.add(item.ref);
    }
  }
  return [...refs];
}

export function shownTable(
  columns: DataColumn[],
  rows: Record<string, DataCell>[],
  locale: Locale,
  lookup: (id: string) => Entity | undefined,
): { columns: ShownColumn[]; rows: ShownCell[][] } {
  const shownItem = (item: DataItem, counted: ReadonlySet<number>): ShownItem => {
    const entity = item.ref ? lookup(item.ref) : undefined;
    return {
      name: entity ? localize(entity.name, locale) : localize(item.name, locale),
      ...(item.qty === undefined || counted.has(item.qty) ? {} : { qty: item.qty }),
      ...(entity ? { href: entityHref(entity) } : {}),
      ...(entity?.icon ? { icon: entity.icon } : {}),
    };
  };
  const amounts = columns.filter((column) => column.type === "number" && AMOUNT_COLUMNS.has(column.key));
  const shownCell = (cell: DataCell, row: Record<string, DataCell>): ShownCell => {
    if (cell === null || cell === undefined || cell === "") return null;
    if (typeof cell === "number" || typeof cell === "string") return cell;
    if (Array.isArray(cell)) {
      const counted = new Set(
        cell.length === 1
          ? amounts.map((column) => row[column.key]).filter((value): value is number => typeof value === "number")
          : [],
      );
      return cell.length > 0 ? cell.map((item) => shownItem(item, counted)) : null;
    }
    return isLocalized(cell) ? localize(cell, locale) || null : null;
  };
  const shownColumns: ShownColumn[] = columns.map((column) => ({
    key: column.key,
    label: localize(column.label, locale),
    type: column.type,
  }));
  return {
    columns: shownColumns,
    rows: rows.map((row) => shownColumns.map((column) => shownCell(row[column.key], row))),
  };
}
