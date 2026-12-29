import type { Locale } from "@/i18n/locales";
import { clothingNumber } from "@/lib/character";
import type { DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { countedIn, listingsFromTable, sellsForNeighbors, type ShopListing } from "@/lib/shop-listing";
import type { Clothing } from "@/types/game-data";

export type PackedOffer = readonly [shop: number] | readonly [shop: number, price: number, currency: number];

export interface PieceOffers {
  shops: readonly string[];
  currencies: readonly string[];
  you: Readonly<Record<string, PackedOffer>>;
  neighbors: Readonly<Record<string, PackedOffer>>;
}

export interface Offer {
  shop: string;
  price?: number;
  currency?: string;
}

export interface PriceTotal {
  lines: { currency: string; price: number }[];
  missing: number;
}

export type Wearer = "you" | "neighbors";

export const NO_OFFERS: PieceOffers = { shops: [], currencies: [], you: {}, neighbors: {} };

function regularFirst(listings: readonly ShopListing[]): ShopListing | undefined {
  return listings.find((listing) => !listing.temporary) ?? listings[0];
}

function sourceOffer(piece: Clothing, locale: Locale): Offer | null {
  const source = piece.sources?.value?.[0];
  const shop = source ? localize(source.label, locale) : "";
  if (!source || !shop) return null;
  const currency = countedIn(source.currency, locale);
  return source.price && currency ? { shop, price: source.price, currency } : { shop };
}

export function pieceOffers(
  clothing: readonly Clothing[],
  table: DataTable | null,
  locale: Locale,
): PieceOffers {
  const listings = listingsFromTable(table, locale);
  const shops: string[] = [];
  const currencies: string[] = [];
  const placeIn = (names: string[], name: string): number => {
    const at = names.indexOf(name);
    return at < 0 ? names.push(name) - 1 : at;
  };
  const pack = (offer: Offer): PackedOffer =>
    offer.price !== undefined && offer.currency
      ? [placeIn(shops, offer.shop), offer.price, placeIn(currencies, offer.currency)]
      : [placeIn(shops, offer.shop)];
  const you: Record<string, PackedOffer> = {};
  const neighbors: Record<string, PackedOffer> = {};
  for (const piece of clothing) {
    const id = clothingNumber(piece.id);
    if (!id) continue;
    const sold = (listings.get(piece.id) ?? []).filter((listing) => listing.price > 0);
    const own = regularFirst(sold.filter((listing) => !sellsForNeighbors(listing.sectionId))) ?? sourceOffer(piece, locale);
    const neighbor = regularFirst(sold.filter((listing) => sellsForNeighbors(listing.sectionId)));
    if (own) you[id] = pack(own);
    if (neighbor) neighbors[id] = pack(neighbor);
  }
  return { shops, currencies, you, neighbors };
}

export function offerFor(offers: PieceOffers, wearer: Wearer, id: number): Offer | null {
  const packed = offers[wearer][id];
  if (!packed) return null;
  const shop = offers.shops[packed[0]];
  return packed.length === 3 ? { shop, price: packed[1], currency: offers.currencies[packed[2]] } : { shop };
}

export function totalFor(offers: PieceOffers, wearer: Wearer, ids: readonly number[]): PriceTotal {
  const sums = new Map<string, number>();
  let missing = 0;
  for (const id of ids) {
    const offer = offerFor(offers, wearer, id);
    if (offer?.price === undefined || !offer.currency) missing += 1;
    else sums.set(offer.currency, (sums.get(offer.currency) ?? 0) + offer.price);
  }
  return { lines: [...sums].map(([currency, price]) => ({ currency, price })), missing };
}
