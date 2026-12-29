import type { DataCell } from "@/lib/data-tables";

export const YIELD_SECTION = "yield";
const CHANCE_COLUMNS = ["one", "two", "three"];
const WHOLE = 100;

export interface YieldGap {
  total: number;
  rest: number;
}

export function yieldGap(rows: readonly Record<string, DataCell>[]): YieldGap | null {
  const totals = rows
    .filter((row) => CHANCE_COLUMNS.every((key) => typeof row[key] === "number"))
    .map((row) => CHANCE_COLUMNS.reduce((sum, key) => sum + Number(row[key]), 0));
  const total = Math.min(WHOLE, ...totals);
  return total < WHOLE ? { total, rest: WHOLE - total } : null;
}
