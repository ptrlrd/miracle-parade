import type { DataCell, DataItem, DataSection, DataTable } from "@/lib/data-tables";
import type { Localized } from "@/types/game-data";

const PERCENT = 100;
const HALF_STEP = 2;

type Row = Record<string, DataCell>;

export interface PoolBundle {
  amounts: number[];
  chance: number;
  total: number;
}

export interface PoolPrice {
  price: number;
  items: DataItem[];
}

export interface PoolTerms {
  currency: Localized;
  min: number;
  max: number;
  bundles: PoolBundle[];
  prices: PoolPrice[];
  count: number;
  total: number;
}

const items = (cell: DataCell): DataItem[] => (Array.isArray(cell) ? cell : []);
const isCut = (chance: number) => !Number.isInteger(chance * HALF_STEP);

export function exactChances(rows: readonly Row[]): number[] {
  const listed = rows.map((row) => (typeof row.chance === "number" ? row.chance : 0));
  const cut = listed.filter(isCut);
  const whole = listed.filter((chance) => !isCut(chance)).reduce((sum, chance) => sum + chance, 0);
  const share = cut.length > 0 ? (PERCENT - whole) / cut.length : 0;
  const rounds = cut.every((chance) => Math.floor(share * 10) / 10 === chance);
  return listed.map((chance) => (isCut(chance) && rounds ? share : chance));
}

export function poolTerms(pool: DataSection | undefined, exchange: DataSection | undefined): PoolTerms | null {
  const rows = pool?.rows ?? [];
  const paid = rows.map((row) => items(row.item)[0]);
  const currency = paid[0]?.name;
  if (!currency?.eng || paid.some((item) => !item || item.ref || !item.qty || item.name.eng !== currency.eng)) return null;
  const chances = exactChances(rows);
  if (chances.some((chance) => chance <= 0)) return null;
  const bundles: PoolBundle[] = [];
  chances.forEach((chance, at) => {
    const amount = paid[at].qty!;
    const alike = bundles.find((bundle) => bundle.chance === chance);
    if (alike) {
      alike.amounts.push(amount);
      alike.total += chance;
    } else bundles.push({ amounts: [amount], chance, total: chance });
  });
  const pieces = (exchange?.rows ?? []).filter((row) => /^(?:clothing|furniture)\./.test(items(row.item)[0]?.ref ?? ""));
  const prices = [...new Set(pieces.map((row) => row.price).filter((price) => typeof price === "number"))]
    .sort((a, b) => b - a)
    .map((price) => ({ price, items: pieces.filter((row) => row.price === price).flatMap((row) => items(row.item)) }));
  const amounts = paid.map((item) => item.qty!);
  return {
    currency,
    min: Math.min(...amounts),
    max: Math.max(...amounts),
    bundles,
    prices,
    count: pieces.length,
    total: prices.reduce((sum, each) => sum + each.price * pieces.filter((row) => row.price === each.price).length, 0),
  };
}

export function withExactChances(section: DataSection): DataSection {
  const chances = exactChances(section.rows);
  return {
    ...section,
    rows: section.rows.map((row, at) =>
      typeof row.chance === "number" ? { ...row, chance: Math.round(chances[at] * PERCENT) / PERCENT } : row,
    ),
  };
}

export function exchangeRate(currencies: DataTable | null, wanted: string | undefined, paying: string): number | null {
  const rows = currencies?.sections.find((section) => section.id === "exchange")?.rows ?? [];
  const row = rows.find(
    (each) => items(each.from).some((item) => item.name.eng === wanted) && items(each.to).some((item) => item.name.eng === paying),
  );
  return typeof row?.rate === "number" ? row.rate : null;
}
