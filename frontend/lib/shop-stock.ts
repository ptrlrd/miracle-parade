import type { DataSection, DataTable } from "@/lib/data-tables";
import type { ShopStock } from "@/types/game-data";

export function shopShelves(table: DataTable | null, stock: ShopStock | undefined): DataSection[] {
  if (!table || !stock) return [];
  return table.sections.filter((section) => section.id.startsWith(stock.prefix));
}

export function shelfTitle(title: string): string {
  return title.replace(/^[^:：]*[:：]\s*/, "") || title;
}
