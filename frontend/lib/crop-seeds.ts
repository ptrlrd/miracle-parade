import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataMention, DataSection, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export const CROP_GRADES_TABLE = "crop-grades";
export const GRADE_COLUMNS: readonly string[] = ["item", "grade", "rank", "sell", "market_low", "market_high", "plant"];
const SHOP_NAME_END = /[:：]/;
const PASSING_SECTION = /daily|offer|event/;

export interface SeedOffer {
  sectionId: string;
  shop: string;
  price: number;
  currency: string;
  currencyKey: string;
  level?: number;
  limit?: number;
}

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function cellItems(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

const plain = (text: string | undefined) => (text ?? "").trim().toLowerCase();

export interface SeedListing {
  offer: SeedOffer;
  rotating: boolean;
}

function sameTerms(a: SeedOffer, b: SeedOffer): boolean {
  return (
    a.shop === b.shop &&
    a.price === b.price &&
    a.currencyKey === b.currencyKey &&
    a.level === b.level &&
    a.limit === b.limit
  );
}

export function seedListings(table: DataTable | null | undefined, seedName: string, locale: Locale): SeedListing[] {
  const wanted = plain(seedName);
  if (!wanted) return [];
  const found: { offer: SeedOffer; passing: boolean }[] = [];
  for (const section of table?.sections ?? []) {
    for (const row of section.rows) {
      if (!cellItems(row.item).some((item) => plain(item.name.eng) === wanted)) continue;
      if (typeof row.price !== "number" || row.price < 0 || !isLocalized(row.currency)) continue;
      const shop = localize(section.title, locale).split(SHOP_NAME_END)[0].trim();
      const currency = localize(row.currency, locale);
      if (!shop || !currency) continue;
      found.push({
        passing: PASSING_SECTION.test(section.id),
        offer: {
          sectionId: section.id,
          shop,
          price: row.price,
          currency,
          currencyKey: row.currency.eng ?? currency,
          ...(typeof row.level === "number" ? { level: row.level } : {}),
          ...(typeof row.limit === "number" ? { limit: row.limit } : {}),
        },
      });
    }
  }
  const ordered = [...found.filter((entry) => !entry.passing), ...found.filter((entry) => entry.passing)];
  return ordered
    .filter(({ offer }, at) => ordered.findIndex((other) => sameTerms(other.offer, offer)) === at)
    .map((entry) => ({ offer: entry.offer, rotating: entry.passing }));
}

export function seedOffer(table: DataTable | null | undefined, seedName: string, locale: Locale): SeedOffer | null {
  return seedListings(table, seedName, locale)[0]?.offer ?? null;
}

export function gradeMention(mention: DataMention, table: DataTable | null | undefined): DataMention {
  if (mention.key !== CROP_GRADES_TABLE) return mention;
  const section: DataSection | undefined = table?.sections.find((candidate) => candidate.id === mention.section.id);
  if (!section || section.rows.length < 2) return mention;
  const columns = section.columns.filter((column) => GRADE_COLUMNS.includes(column.key));
  if (columns.length === 0) return mention;
  return {
    ...mention,
    section: { ...mention.section, columns },
    rows: section.rows,
  };
}
