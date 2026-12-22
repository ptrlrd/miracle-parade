import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { normalizeQuery } from "@/lib/search-index";

const STAR_GRADES = [1, 2, 3] as const;
const MAX_QTY = 9999;

export interface PriceRange {
  low: number;
  high?: number;
}

export interface DishPrice extends PriceRange {
  fixed: boolean;
}

export const STAR_PRICES = "sell price by stars";
const FEASTS = { id: "miracle-feasts", column: "feast" } as const;
const DISHES = { id: "dishes", column: "dish" } as const;

export function shortKey(id: string): string {
  return id.slice(id.indexOf(".") + 1);
}

export function parseStarPrices(text: string): number[] {
  const prices: number[] = [];
  for (const match of text.matchAll(/(★+)\s*(\d[\d,]*)/g)) {
    prices[match[1].length - 1] = Number(match[2].replace(/,/g, ""));
  }
  const complete = prices.length > 0 && Array.from(prices).every((price) => price !== undefined);
  return complete ? prices.slice(0, STAR_GRADES.length) : [];
}

function cellItems(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function numberCell(cell: DataCell): number | undefined {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : undefined;
}

function rowsOf(cooking: DataTable | null | undefined, id: string) {
  return cooking?.sections.find((each) => each.id === id)?.rows ?? [];
}

export function dishPrices(cooking: DataTable | null | undefined): Map<string, DishPrice> {
  const prices = new Map<string, DishPrice>();
  const keep = (cell: DataCell, price: DishPrice) => {
    for (const dish of cellItems(cell)) {
      if (dish.ref && !prices.has(dish.ref)) prices.set(dish.ref, price);
    }
  };
  for (const row of rowsOf(cooking, FEASTS.id)) {
    const price = numberCell(row.price);
    if (price !== undefined) keep(row[FEASTS.column], { low: price, high: price, fixed: true });
  }
  for (const row of rowsOf(cooking, DISHES.id)) {
    const low = numberCell(row.priceLow);
    const high = numberCell(row.priceHigh);
    if (low !== undefined) {
      keep(row[DISHES.column], { low, ...(high === undefined ? {} : { high }), fixed: false });
    }
  }
  return prices;
}

export function clampQty(value: number, most: number = MAX_QTY): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(most, Math.max(1, Math.floor(value)));
}

export interface NamedEntry<T> {
  item: T;
  name: string;
}

export function prepareNames<T extends { name: string }>(items: readonly T[]): NamedEntry<T>[] {
  return items.map((item) => ({ item, name: normalizeQuery(item.name) }));
}

export function matchNames<T>(
  index: readonly NamedEntry<T>[],
  query: string,
  keep: (item: T) => boolean = () => true,
): T[] {
  const q = normalizeQuery(query);
  const parts = q.split(" ").filter(Boolean);
  const hits = index.filter(
    (entry) => keep(entry.item) && parts.every((part) => entry.name.includes(part)),
  );
  if (!q) return hits.map((entry) => entry.item);
  const rank = (entry: NamedEntry<T>) => (entry.name === q ? 0 : entry.name.startsWith(q) ? 1 : 2);
  return hits
    .map((entry, at) => ({ entry, at }))
    .sort((a, b) => rank(a.entry) - rank(b.entry) || a.at - b.at)
    .map((hit) => hit.entry.item);
}
