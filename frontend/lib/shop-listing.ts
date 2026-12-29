import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataMention, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { counted } from "@/lib/plural";
import type { Localized } from "@/types/game-data";

export const SHOP_TABLE = "shops";
export const DOUGH = "Dough";
const SHOP_NAME_END = /[:：]/;
const TEMPORARY_SECTION = /offer|event/;
const NEIGHBOR_SECTION = /^wardrobe(?:-|$)/;

export function countedIn(currency: Localized | undefined, locale: Locale): string {
  const shown = localize(currency, locale);
  return locale === "eng" ? counted(shown) : shown;
}

export function sellsForNeighbors(sectionId: string): boolean {
  return NEIGHBOR_SECTION.test(sectionId);
}

export interface ShopListing {
  shop: string;
  sectionId: string;
  price: number;
  currency: string;
  currencyKey: string;
  temporary: boolean;
  level?: number;
  limit?: number;
  restocks?: string;
  free?: string;
}

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function cellItems(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function unitPrice(row: Record<string, DataCell>, entityId: string): number | null {
  if (typeof row.price !== "number" || row.price < 0) return null;
  const item = cellItems(row.item).find((candidate) => candidate.ref === entityId);
  if (!item) return null;
  const qty = item.qty && item.qty > 0 ? item.qty : 1;
  return row.price / qty;
}

function listingFor(
  entityId: string,
  sectionId: string,
  sectionTitle: Localized,
  row: Record<string, DataCell>,
  locale: Locale,
): ShopListing | null {
  const price = unitPrice(row, entityId);
  if (price === null || !isLocalized(row.currency)) return null;
  const shop = localize(sectionTitle, locale).split(SHOP_NAME_END)[0].trim();
  const currency = countedIn(row.currency, locale);
  if (!shop || !currency) return null;
  return {
    shop,
    sectionId,
    price,
    currency,
    currencyKey: row.currency.eng ?? currency,
    temporary: TEMPORARY_SECTION.test(sectionId),
    ...(typeof row.level === "number" ? { level: row.level } : {}),
    ...(typeof row.limit === "number" ? { limit: row.limit } : {}),
    ...(isLocalized(row.restocks) ? { restocks: localize(row.restocks, locale) } : {}),
  };
}

const paidIn = ({ shop, currencyKey }: ShopListing) => `${shop}|${currencyKey}`;

function withFreeOnesNoted(listings: readonly ShopListing[]): ShopListing[] {
  const paid = new Set(listings.filter((listing) => listing.price > 0).map(paidIn));
  const free = new Map(listings.filter((listing) => listing.price === 0).map((listing) => [paidIn(listing), listing.restocks]));
  return listings
    .filter((listing) => listing.price > 0 || !paid.has(paidIn(listing)))
    .map((listing) => {
      const note = listing.price > 0 ? free.get(paidIn(listing)) : undefined;
      return note ? { ...listing, free: note } : listing;
    });
}

function distinct(listings: readonly ShopListing[]): ShopListing[] {
  const best = new Map<string, ShopListing>();
  for (const listing of withFreeOnesNoted(listings)) {
    const key = paidIn(listing);
    const held = best.get(key);
    const better =
      !held ||
      (held.temporary && !listing.temporary) ||
      (held.temporary === listing.temporary && listing.price < held.price);
    if (better) best.set(key, listing);
  }
  return [...best.values()].sort(
    (a, b) =>
      Number(b.currencyKey === DOUGH) - Number(a.currencyKey === DOUGH) ||
      a.shop.localeCompare(b.shop) ||
      a.price - b.price,
  );
}

export function listingsFromMentions(
  entityId: string,
  mentions: readonly DataMention[],
  locale: Locale,
): ShopListing[] {
  const found: ShopListing[] = [];
  for (const mention of mentions) {
    if (mention.key !== SHOP_TABLE) continue;
    for (const row of mention.rows) {
      const listing = listingFor(entityId, mention.section.id, mention.section.title, row, locale);
      if (listing) found.push(listing);
    }
  }
  return distinct(found);
}

export function listingsFromTable(
  table: DataTable | null | undefined,
  locale: Locale,
): Map<string, ShopListing[]> {
  const found = new Map<string, ShopListing[]>();
  for (const section of table?.sections ?? []) {
    for (const row of section.rows) {
      for (const item of cellItems(row.item)) {
        if (!item.ref) continue;
        const listing = listingFor(item.ref, section.id, section.title, row, locale);
        if (!listing) continue;
        found.set(item.ref, [...(found.get(item.ref) ?? []), listing]);
      }
    }
  }
  return new Map([...found].map(([ref, listings]) => [ref, distinct(listings)]));
}

export function cheapestDough(listings: readonly ShopListing[] | undefined): number | null {
  const prices = (listings ?? []).filter((listing) => listing.currencyKey === DOUGH).map((listing) => listing.price);
  return prices.length > 0 ? Math.min(...prices) : null;
}

export function doughPrices(table: DataTable | null | undefined, locale: Locale): Map<string, number> {
  const prices = new Map<string, number>();
  for (const [ref, listings] of listingsFromTable(table, locale)) {
    const price = cheapestDough(listings);
    if (price !== null) prices.set(ref, price);
  }
  return prices;
}

export function purchaseTerms(listing: Pick<ShopListing, "level" | "limit">): { level?: number; limit?: number } {
  return {
    ...(listing.level !== undefined && listing.level > 1 ? { level: listing.level } : {}),
    ...(listing.limit !== undefined && listing.limit > 1 ? { limit: listing.limit } : {}),
  };
}
