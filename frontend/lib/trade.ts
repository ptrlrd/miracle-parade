import { isServer, type GameServer } from "./daily-reset";
import {
  FRIEND_NOTE_MAX,
  cleanStarCode,
  starCodeError,
  textError,
  tidyText,
  type FriendCardError,
} from "./friend-card";
import { normalizeQuery, type IndexEntry, type PreparedEntry } from "./search-index";

export const TRADE_PATH = "/market?view=trading";
export const TRADE_KINDS = ["sell", "wanted"] as const;
export type TradeKind = (typeof TRADE_KINDS)[number];
export const TRADE_FILTERS = ["all", ...TRADE_KINDS] as const;
export type TradeFilter = (typeof TRADE_FILTERS)[number];
export const TRADE_REPORT_REASONS = ["not_in_game", "rude_note", "wrong_code", "other"] as const;
export type TradeReportReason = (typeof TRADE_REPORT_REASONS)[number];
export const TRADE_PER_KIND = 5;
export const TRADE_SEARCH_MAX = 40;
export const TRADE_ITEM_KINDS = ["critter", "crop", "forage", "furniture", "clothing", "item", "recipe"];
export const TRADE_QUANTITY_MAX = 9999;
export const TRADE_PRICE_MAX = 9_999_999;
export const TRADE_MATCHES = 8;

export interface TradeDraft {
  item: string;
  quantity: string;
  price: string;
  server: string;
  starCode: string;
  note: string;
}

export interface TradeFields {
  kind: TradeKind;
  item: string;
  quantity: number;
  price: number | null;
  server: GameServer;
  starCode: string;
  note: string;
}

export type TradeError = FriendCardError | "item" | "quantity" | "price";
export type TradeCheck =
  | { ok: true; listing: TradeFields }
  | { ok: false; field: keyof TradeDraft; error: TradeError };

const WHOLE = /^\d{1,7}$/;

function whole(text: string, most: number): number | null {
  const raw = text.trim();
  if (!WHOLE.test(raw)) return null;
  const value = Number(raw);
  return value >= 1 && value <= most ? value : null;
}

export function checkTrade(kind: TradeKind, draft: TradeDraft): TradeCheck {
  if (!draft.item) return { ok: false, field: "item", error: "item" };
  const quantity = whole(draft.quantity, TRADE_QUANTITY_MAX);
  if (quantity === null) return { ok: false, field: "quantity", error: "quantity" };
  const price = draft.price.trim() ? whole(draft.price, TRADE_PRICE_MAX) : null;
  if (draft.price.trim() && price === null) return { ok: false, field: "price", error: "price" };
  if (!isServer(draft.server)) return { ok: false, field: "server", error: "server" };
  const codeError = starCodeError(draft.starCode, draft.server);
  if (codeError) return { ok: false, field: "starCode", error: codeError };
  const starCode = draft.starCode.trim().toUpperCase();
  const note = tidyText(draft.note);
  const noteError = textError(note, FRIEND_NOTE_MAX, "noteLong");
  if (noteError) return { ok: false, field: "note", error: noteError };
  return {
    ok: true,
    listing: { kind, item: draft.item, quantity, price, server: draft.server, starCode, note },
  };
}

export function pickItems(
  index: readonly PreparedEntry[],
  query: string,
  kinds: readonly string[] = TRADE_ITEM_KINDS,
  limit = TRADE_MATCHES,
  exclude: readonly string[] = [],
): IndexEntry[] {
  const wanted = normalizeQuery(query);
  if (!wanted) return [];
  const starts: IndexEntry[] = [];
  const holds: IndexEntry[] = [];
  for (const item of index) {
    if (!kinds.includes(item.entry.kind) || exclude.includes(item.entry.id)) continue;
    if (item.names.some((name) => name.startsWith(wanted))) starts.push(item.entry);
    else if (item.names.some((name) => name.includes(wanted))) holds.push(item.entry);
  }
  return [...starts, ...holds].slice(0, limit);
}

export function knownTradeCode(code: string, server: string): string {
  return cleanStarCode(code, server) ?? "";
}

export function ownCount(listings: readonly { kind: TradeKind }[], kind: TradeKind): number {
  return listings.filter((listing) => listing.kind === kind).length;
}
