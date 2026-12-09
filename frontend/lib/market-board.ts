import type { Locale } from "@/i18n/locales";
import { RESET_LOCAL_HOUR, SERVER_UTC_OFFSET, isServer, type GameServer } from "@/lib/daily-reset";
import type { DataTable } from "@/lib/data-tables";
import { FRIEND_NAME_MAX, cleanStarCode, textError, tidyText } from "@/lib/friend-card";
import { localize } from "@/lib/localize";
import { shelfTitle } from "@/lib/shop-stock";
import type { EntityKind, ExtraDetail, Localized } from "@/types/game-data";

export const MARKET_PATH = "/tools/market-board";
export const MARKET_VIEWS = ["crops", "goods"] as const;
export type MarketView = (typeof MARKET_VIEWS)[number];

export const MAX_MARKET_CROPS = 60;
export const MAX_MARKET_GOODS = 40;
export const MAX_RECENT_GOODS = 12;
export const PRICE_CHANGE_LOCAL_HOURS = [12, 20] as const;
export const RESET_LOCAL_HOURS = [RESET_LOCAL_HOUR] as const;

const PRICE_RANGE_LABEL = "greenmarket price range";
const PRICE_RANGE = /(\d[\d,]*)\s*[–—-]\s*(\d[\d,]*)/;
const SHOP_TABLE_PREFIX = "glenn-";
const ALWAYS_STOCKED = "always in stock";
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export interface MarketCrop {
  id: string;
  name: string;
  kind: EntityKind;
  icon?: string;
  min: number;
  max: number;
}

export interface MarketGood {
  id: string;
  name: string;
  kind: EntityKind;
  icon?: string;
  price?: number;
  shelf: string;
}

export interface MarketCatalog {
  crops: MarketCrop[];
  goods: MarketGood[];
}

export const EMPTY_CATALOG: MarketCatalog = { crops: [], goods: [] };

interface Listed {
  id: string;
  kind: EntityKind;
  name: Localized;
  icon?: string;
  extra?: ExtraDetail[];
}

export function greenmarketRange(
  extra: readonly ExtraDetail[] | undefined,
): { min: number; max: number } | null {
  const fact = extra?.find(
    (row) => (row.label.eng ?? "").trim().toLowerCase() === PRICE_RANGE_LABEL,
  );
  const found = PRICE_RANGE.exec(fact?.value.eng ?? "");
  if (!found) return null;
  const [min, max] = [found[1], found[2]].map((part) => Number(part.replace(/,/g, "")));
  return min <= max ? { min, max } : null;
}

function alwaysStocked(restocks: unknown): boolean {
  const text =
    typeof restocks === "string" ? restocks : ((restocks as Localized | null)?.eng ?? "");
  return text.trim().toLowerCase().startsWith(ALWAYS_STOCKED);
}

export function buildMarketCatalog(input: {
  growable: readonly Listed[];
  stocked: readonly Listed[];
  shops: DataTable | null | undefined;
  locale: Locale;
}): MarketCatalog {
  const { locale } = input;
  const crops: MarketCrop[] = [];
  for (const entity of input.growable) {
    const range = greenmarketRange(entity.extra);
    if (!range) continue;
    crops.push({
      id: entity.id,
      name: localize(entity.name, locale),
      kind: entity.kind,
      ...(entity.icon ? { icon: entity.icon } : {}),
      ...range,
    });
  }

  const known = new Map(input.stocked.map((entity) => [entity.id, entity]));
  const goods = new Map<string, MarketGood>();
  const sections = (input.shops?.sections ?? [])
    .filter((section) => section.id.startsWith(SHOP_TABLE_PREFIX))
    .sort((a, b) => Number(a.id.endsWith("-offers")) - Number(b.id.endsWith("-offers")));
  for (const section of sections) {
    const shelf = shelfTitle(localize(section.title, locale));
    for (const row of section.rows) {
      if (alwaysStocked(row.restocks) || !Array.isArray(row.item)) continue;
      for (const item of row.item) {
        const entity = item.ref ? known.get(item.ref) : undefined;
        if (!entity || goods.has(entity.id)) continue;
        goods.set(entity.id, {
          id: entity.id,
          name: localize(entity.name, locale),
          kind: entity.kind,
          ...(entity.icon ? { icon: entity.icon } : {}),
          ...(typeof row.price === "number" ? { price: row.price } : {}),
          shelf,
        });
      }
    }
  }
  return { crops, goods: [...goods.values()] };
}

export function lastTurn(server: GameServer, localHours: readonly number[], nowMs: number): number {
  return turns(server, localHours, nowMs)
    .filter((turn) => turn <= nowMs)
    .reduce((latest, turn) => Math.max(latest, turn));
}

export function nextTurn(server: GameServer, localHours: readonly number[], nowMs: number): number {
  return turns(server, localHours, nowMs)
    .filter((turn) => turn > nowMs)
    .reduce((soonest, turn) => Math.min(soonest, turn));
}

function turns(server: GameServer, localHours: readonly number[], nowMs: number): number[] {
  const offset = SERVER_UTC_OFFSET[server] * HOUR_MS;
  const midnight = Math.floor((nowMs + offset) / DAY_MS) * DAY_MS;
  return [-1, 0, 1].flatMap((day) =>
    localHours.map((hour) => midnight + day * DAY_MS + hour * HOUR_MS - offset),
  );
}

export function timeLeft(untilMs: number, nowMs: number): { hours: number; minutes: number } {
  const minutes = Math.max(0, Math.ceil((untilMs - nowMs) / 60_000));
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

export interface MarketDraft {
  starCode: string;
  server: string;
  name: string;
  prices: Record<string, string>;
  goods: string[];
}

export const EMPTY_DRAFT: MarketDraft = { starCode: "", server: "", name: "", prices: {}, goods: [] };

export interface MarketListingFields {
  starCode: string;
  server: GameServer;
  name: string;
  crops: { id: string; price: number }[];
  shop: string[];
}

export type MarketDraftError =
  | "code"
  | "server"
  | "nameLong"
  | "characters"
  | "mention"
  | "link"
  | "priceMissing"
  | "priceRange"
  | "tooMany"
  | "empty";

export type MarketDraftCheck =
  | { ok: true; listing: MarketListingFields }
  | { ok: false; error: MarketDraftError; crop?: MarketCrop };

export function checkMarketDraft(draft: MarketDraft, catalog: MarketCatalog): MarketDraftCheck {
  const starCode = cleanStarCode(draft.starCode);
  if (!starCode) return { ok: false, error: "code" };
  if (!isServer(draft.server)) return { ok: false, error: "server" };
  const name = tidyText(draft.name);
  const nameError = textError(name, FRIEND_NAME_MAX, "nameLong");
  if (nameError) return { ok: false, error: nameError as MarketDraftError };

  const crops: MarketListingFields["crops"] = [];
  for (const crop of catalog.crops) {
    const typed = draft.prices[crop.id];
    if (typed === undefined) continue;
    if (!/^\d{1,7}$/.test(typed.trim())) return { ok: false, error: "priceMissing", crop };
    const price = Number(typed.trim());
    if (price < crop.min || price > crop.max) return { ok: false, error: "priceRange", crop };
    crops.push({ id: crop.id, price });
  }
  const sold = new Set(catalog.goods.map((good) => good.id));
  const shop = [...new Set(draft.goods)].filter((id) => sold.has(id));
  if (crops.length > MAX_MARKET_CROPS || shop.length > MAX_MARKET_GOODS) {
    return { ok: false, error: "tooMany" };
  }
  if (crops.length === 0 && shop.length === 0) return { ok: false, error: "empty" };
  return { ok: true, listing: { starCode, server: draft.server, name, crops, shop } };
}

export interface MarketMemory {
  starCode: string;
  server: string;
  name: string;
  token: string;
  recent: string[];
}

export const EMPTY_MEMORY: MarketMemory = {
  starCode: "",
  server: "",
  name: "",
  token: "",
  recent: [],
};

export function parseMarketMemory(raw: string | null): MarketMemory {
  let data: unknown = null;
  try {
    data = JSON.parse(raw ?? "null");
  } catch {
    data = null;
  }
  if (typeof data !== "object" || data === null) return EMPTY_MEMORY;
  const saved = data as Record<string, unknown>;
  const text = (value: unknown, limit: number) =>
    typeof value === "string" && value.length <= limit ? value : "";
  return {
    starCode: cleanStarCode(text(saved.starCode, 60)) ?? "",
    server: isServer(saved.server) ? saved.server : "",
    name: text(saved.name, 60),
    token: text(saved.token, 200),
    recent: Array.isArray(saved.recent)
      ? saved.recent
          .filter((id): id is string => typeof id === "string" && id.length <= 80)
          .slice(0, MAX_RECENT_GOODS)
      : [],
  };
}

export function rememberGoods(recent: readonly string[], picked: readonly string[]): string[] {
  return [...new Set([...picked, ...recent])].slice(0, MAX_RECENT_GOODS);
}

export interface MarketAddress {
  view: MarketView;
  item: string | null;
  share: boolean;
}

export function readMarketAddress(params: URLSearchParams): MarketAddress {
  const view = params.get("view");
  const item = params.get("item");
  return {
    view: view === "goods" ? "goods" : "crops",
    item: item && /^[A-Za-z0-9._-]{1,80}$/.test(item) ? item : null,
    share: params.get("share") === "1",
  };
}

export function writeMarketAddress(params: URLSearchParams, address: MarketAddress): void {
  if (address.view === "goods") params.set("view", "goods");
  else params.delete("view");
  if (address.item) params.set("item", address.item);
  else params.delete("item");
  if (address.share) params.set("share", "1");
  else params.delete("share");
}

export function marketItemHref(view: MarketView, id: string): string {
  const params = new URLSearchParams();
  writeMarketAddress(params, { view, item: id, share: false });
  return `${MARKET_PATH}?${params.toString()}`;
}

export const MARKET_SHARE_HREF = `${MARKET_PATH}?share=1#share`;
