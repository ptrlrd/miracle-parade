import type { Locale } from "@/i18n/locales";
import type { DataCell, DataSection, DataTable } from "@/lib/data-tables";
import { countedIn } from "@/lib/shop-listing";
import type { ShopStock } from "@/types/game-data";

export function shopShelves(table: DataTable | null, stock: ShopStock | undefined): DataSection[] {
  if (!table || !stock) return [];
  return table.sections.filter((section) => section.id.startsWith(stock.prefix));
}

export function shelvesFor(shelves: readonly DataSection[], currency: string | undefined): DataSection[] {
  const paysWith = (cell: DataCell) =>
    typeof cell === "object" && cell !== null && !Array.isArray(cell) && cell.eng === currency;
  return shelves
    .map((shelf) => ({ ...shelf, rows: shelf.rows.filter((row) => paysWith(row.currency)) }))
    .filter((shelf) => shelf.rows.length > 0);
}

function sentenceCase(title: string): string {
  return title
    .replace(/\s+&\s+/g, " and ")
    .split(" ")
    .map((word, at) => (at > 0 && /^\(?[A-Z][a-z]+\)?$/.test(word) ? word.toLowerCase() : word))
    .join(" ");
}

export function shelfTitle(title: string, locale?: string): string {
  const shelf = title.replace(/^[^:：]*[:：]\s*/, "") || title;
  return locale === "eng" ? sentenceCase(shelf) : shelf;
}

export interface PriceRange {
  currency: string;
  currencyKey: string;
  min: number;
  max: number;
}

export interface StockSummary {
  count: number;
  ranges: PriceRange[];
}

function localizedText(cell: DataCell, locale: Locale): { shown: string; key: string } | null {
  if (typeof cell !== "object" || cell === null || Array.isArray(cell)) return null;
  const shown = countedIn(cell, locale);
  return shown ? { shown, key: cell.eng ?? shown } : null;
}

export function stockSummary(sections: readonly DataSection[], locale: Locale): StockSummary {
  const ranges = new Map<string, PriceRange>();
  let count = 0;
  for (const section of sections) {
    for (const row of section.rows) {
      count += 1;
      const currency = localizedText(row.currency, locale);
      if (typeof row.price !== "number" || !currency) continue;
      const held = ranges.get(currency.key);
      ranges.set(currency.key, {
        currency: currency.shown,
        currencyKey: currency.key,
        min: Math.min(held?.min ?? row.price, row.price),
        max: Math.max(held?.max ?? row.price, row.price),
      });
    }
  }
  return { count, ranges: [...ranges.values()] };
}
