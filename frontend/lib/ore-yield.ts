export const MOST_NEEDED = 999;

export interface Deposit {
  key: string;
  name: string;
  chance: number;
  hits: number;
  perHit?: number;
}

export function depositsNeeded(need: number, { chance, hits, perHit = 1 }: Pick<Deposit, "chance" | "hits" | "perHit">): number {
  const each = (chance / 100) * hits * perHit;
  return each > 0 ? Math.ceil(Number((need / each).toFixed(6))) : 0;
}

export function readNeed(text: string): { text: string; need: number | null } {
  const digits = text.replace(/\D/g, "").slice(0, 6);
  if (!digits || Number(digits) === 0) return { text: digits, need: null };
  const need = Math.min(MOST_NEEDED, Number(digits));
  return { text: String(need), need };
}
