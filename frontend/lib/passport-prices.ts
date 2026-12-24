import type { Locale } from "@/i18n/locales";
import { isServer, type GameServer } from "@/lib/daily-reset";
import type { MarketCatalogCrop, OwnMarketListing } from "@/lib/editor-api";
import { localize } from "@/lib/localize";
import { MAX_MARKET_CROPS, cropPriceFits, type MarketCrop, type MarketListingFields } from "@/lib/market-board";
import type { UidPreview } from "@/lib/uid-import";

export const PASSPORT_PRICES_EVENT = "mp-passport-prices";

export interface PriceRow {
  id: string;
  price: string;
}

export interface PricesDraft {
  rows: PriceRow[];
  dirty: boolean;
}

export const NO_PRICES: PricesDraft = { rows: [], dirty: false };

export type MarketNote = "closed" | "empty" | null;

export type PriceCheck =
  | { ok: true; crops: { id: string; price: number }[] }
  | { ok: false; id: string };

export function pricingCrops(raw: readonly MarketCatalogCrop[], locale: Locale): MarketCrop[] {
  return raw.map((crop) => ({ id: crop.id, name: localize(crop.name, locale), min: crop.min, max: crop.max }));
}

export function rowsFromCrops(crops: readonly { id: string; price: number }[]): PriceRow[] {
  return crops.map((crop) => ({ id: crop.id, price: String(crop.price) }));
}

export function pricesFromPreview(
  preview: UidPreview,
  crops: readonly MarketCrop[],
): { rows: PriceRow[]; left: number } {
  const kept: { row: PriceRow; height: number }[] = [];
  let left = preview.dropped.crops;
  for (const found of preview.market.crops) {
    const crop = crops.find((each) => each.id === found.id);
    if (crop && cropPriceFits(crop, String(found.price)) && kept.length < MAX_MARKET_CROPS) {
      const span = crop.max - crop.min;
      kept.push({
        row: { id: crop.id, price: String(found.price) },
        height: span > 0 ? (found.price - crop.min) / span : 0,
      });
    } else {
      left += 1;
    }
  }
  const rows = kept
    .map((entry, at) => ({ ...entry, at }))
    .sort((a, b) => b.height - a.height || a.at - b.at)
    .map((entry) => entry.row);
  return { rows, left };
}

export function passportPreview(preview: UidPreview, rows: readonly PriceRow[]): UidPreview {
  const kept = new Set(rows.map((row) => row.id));
  return {
    ...preview,
    market: { ...preview.market, crops: preview.market.crops.filter((crop) => kept.has(crop.id)), shop: [] },
    dropped: { ...preview.dropped, shop: 0 },
  };
}

export function pricesBody(
  draft: PricesDraft,
  crops: { id: string; price: number }[],
  server: string,
  storedServer: string | null,
): { server: string; crops: { id: string; price: number }[] } | undefined {
  if (!draft.dirty) return undefined;
  const chosen = pricesServer(server) ?? (crops.length === 0 ? pricesServer(storedServer ?? "") : null);
  return chosen ? { server: chosen, crops } : undefined;
}

export interface StoredPrices {
  server: string | null;
  crops: { id: string; price: number }[];
}

export function storedPrices(prices: StoredPrices): StoredPrices {
  return { server: prices.server, crops: prices.crops.map(({ id, price }) => ({ id, price })) };
}

export function pricesToRestore(before: StoredPrices, now: StoredPrices): { server: GameServer; crops: StoredPrices["crops"] } | null {
  const same = JSON.stringify(storedPrices(before)) === JSON.stringify(storedPrices(now));
  if (same) return null;
  const server = pricesServer(before.server ?? "") ?? pricesServer(now.server ?? "");
  return server ? { server, crops: before.crops } : null;
}

export function marketNote(preview: UidPreview): MarketNote {
  if (preview.market.crops.length > 0) return null;
  return preview.market.open ? "empty" : "closed";
}

export function checkPriceRows(rows: readonly PriceRow[], crops: readonly MarketCrop[]): PriceCheck {
  const checked: { id: string; price: number }[] = [];
  for (const row of rows) {
    const crop = crops.find((each) => each.id === row.id);
    if (!crop || !cropPriceFits(crop, row.price)) return { ok: false, id: row.id };
    checked.push({ id: row.id, price: Number(row.price.trim()) });
  }
  return { ok: true, crops: checked };
}

export type ListingPlan =
  | { kind: "none" }
  | { kind: "blocked" }
  | { kind: "list"; server: GameServer; starCode: string; name: string; crops: { id: string; price: number }[] };

export function planListing(
  alsoList: boolean,
  crops: { id: string; price: number }[],
  server: GameServer | null,
  starCode: string,
  name: string,
): ListingPlan {
  if (!alsoList) return { kind: "none" };
  if (crops.length === 0 || !server || !starCode.trim()) return { kind: "blocked" };
  return { kind: "list", server, starCode, name, crops };
}

export function pricesServer(server: string): GameServer | null {
  return isServer(server) ? server : null;
}

export function listingWithPrices(
  own: OwnMarketListing | null,
  identity: { starCode: string; server: GameServer; name: string },
  prices: readonly { id: string; price: number }[],
): MarketListingFields {
  const fresh = new Set(prices.map((price) => price.id));
  const kept = own && own.server === identity.server && !own.cropsExpired ? own.crops : [];
  const shop = own && own.server === identity.server && !own.shopExpired ? own.shop : [];
  return {
    ...identity,
    crops: [...prices, ...kept.filter((crop) => !fresh.has(crop.id))].slice(0, MAX_MARKET_CROPS),
    shop: shop.map((id) => {
      const price = own?.shopPrices[id];
      return price === undefined ? id : { id, price };
    }),
  };
}
