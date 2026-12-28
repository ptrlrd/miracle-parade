import type { DataCell, DataSection, DataTable } from "@/lib/data-tables";

const MINGLE = "mingle";
const ONE_TIME_REWARDS = "bazaar-first-rewards";

export interface Milestone {
  count: number;
  amount: number;
}

function paid(cell: DataCell | undefined, currency: string): number {
  return Array.isArray(cell)
    ? cell.filter((item) => item.name.eng === currency).reduce((sum, item) => sum + (item.qty ?? 1), 0)
    : 0;
}

function rowsOf(table: DataTable | null | undefined, id: string): DataSection["rows"] {
  return table?.sections.find((section) => section.id === id)?.rows ?? [];
}

export function mingleRange(table: DataTable | null | undefined, currency: string): { min: number; max: number } | null {
  const amounts = rowsOf(table, MINGLE).map((row) => paid(row.reward, currency)).filter((amount) => amount > 0);
  return amounts.length > 0 ? { min: Math.min(...amounts), max: Math.max(...amounts) } : null;
}

export function oneTimeMilestones(table: DataTable | null | undefined, currency: string): Milestone[] {
  return rowsOf(table, ONE_TIME_REWARDS)
    .flatMap((row) => {
      const amount = paid(row.reward, currency);
      return typeof row.count === "number" && amount > 0 ? [{ count: row.count, amount }] : [];
    })
    .sort((a, b) => a.count - b.count);
}
