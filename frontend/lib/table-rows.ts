import type { ReactNode } from "react";

export const PAIR_COLUMNS = 2;

export function isPair(columnCount: number): boolean {
  return columnCount === PAIR_COLUMNS;
}

export function bareNumber(cell: ReactNode): string | null {
  if (typeof cell === "number") return String(cell);
  return typeof cell === "string" && /^\d+([.,]\d+)?$/.test(cell.trim()) ? cell.trim() : null;
}

export function phoneLead(cell: ReactNode, label: string, unit?: (value: string) => string): string | null {
  const numeral = bareNumber(cell);
  if (numeral === null) return null;
  if (unit) return unit(numeral);
  return label ? `${label} ${numeral}` : null;
}
