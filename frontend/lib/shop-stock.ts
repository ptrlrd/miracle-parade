import type { DataSection, DataTable } from "@/lib/data-tables";
import type { ShopStock } from "@/types/game-data";

export function shopShelves(table: DataTable | null, stock: ShopStock | undefined): DataSection[] {
  if (!table || !stock) return [];
  return table.sections.filter((section) => section.id.startsWith(stock.prefix));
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
