import type { Locale } from "@/i18n/locales";
import { RESET_LOCAL_HOUR, SERVER_UTC_OFFSET, isServer, type GameServer } from "@/lib/daily-reset";
import type { DataTable } from "@/lib/data-tables";
import { serverTime } from "@/lib/event-clock";
import { FRIEND_NAME_MAX, readStarCode, starCodeError, textError, tidyText } from "@/lib/friend-card";
import { localize } from "@/lib/localize";
import { matchNames, type NamedEntry } from "@/lib/profit";
import { compactText, normalizeQuery } from "@/lib/search-index";
import { shelfTitle } from "@/lib/shop-stock";
import type { EntityKind, Localized } from "@/types/game-data";

export const MARKET_PATH = "/market";
export const MARKET_VIEWS = ["crops", "goods", "trading"] as const;
export type MarketView = (typeof MARKET_VIEWS)[number];
export type MarketItemView = Exclude<MarketView, "trading">;

export const MAX_MARKET_CROPS = 60;
export const MAX_MARKET_GOODS = 40;
export const MAX_RECENT_GOODS = 12;
export const MAX_MARKET_QUERY = 60;
export const MAX_GOOD_PRICE = 9_999_999;
export const MARKET_SEARCH_LIMIT = 8;
export const PRICE_CHANGE_LOCAL_HOURS = [12, 20] as const;
export const RESET_LOCAL_HOURS = [RESET_LOCAL_HOUR] as const;

const CROP_KEY = /^[a-z0-9][a-z0-9-]{0,39}$/;
const ICON_PREFIX = "https://cdn.miracleparade.com/";
const SHOP_TABLE_PREFIX = "glenn-";
const ALWAYS_STOCKED = "always in stock";
const PER_DAY = /(\d+)\s+a day/i;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export interface MarketEntity {
  id: string;
  kind: EntityKind;
  slug: string;
  icon?: string;
}

export interface MarketCrop {
  id: string;
  name: string;
  english?: string;
  min: number;
  max: number;
  entity?: MarketEntity;
  icon?: string;
}

export interface MarketGood {
  id: string;
  name: string;
  english?: string;
  kind: EntityKind;
  icon?: string;
  price?: number;
  shelf: string;
  perDay?: number;
}

export interface MarketPeriod {
  start: string;
  end: string;
  groups: string[][];
}

export interface MarketCatalog {
  crops: MarketCrop[];
  goods: MarketGood[];
  periods: MarketPeriod[];
}

export const EMPTY_CATALOG: MarketCatalog = { crops: [], goods: [], periods: [] };

interface Listed {
  id: string;
  kind: EntityKind;
  name: Localized;
  icon?: string;
}

interface Grown extends Listed {
  slug: string;
}

interface WantedWindow {
  start: string;
  end: string;
  groups: { crops: Localized[] }[];
}

function namesOf(name: Localized, locale: Locale): { name: string; english?: string } {
  const local = localize(name, locale);
  return { name: local, ...(name.eng && name.eng !== local ? { english: name.eng } : {}) };
}

function ownIcon(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 300 || /\s/.test(value)) return undefined;
  return value.startsWith(ICON_PREFIX) ? value : undefined;
}

export function cropArt(crop: {
  id: string;
  entity?: MarketEntity | null;
  icon?: string | null;
}): { id: string; kind: EntityKind; icon?: string } | undefined {
  const icon = crop.entity?.icon ?? crop.icon;
  if (crop.entity) return { id: crop.entity.id, kind: crop.entity.kind, ...(icon ? { icon } : {}) };
  return icon ? { id: crop.id, kind: "crop", icon } : undefined;
}

function readCrops(
  table: DataTable | null | undefined,
  grown: ReadonlyMap<string, Grown>,
  locale: Locale,
): { crops: MarketCrop[]; names: Map<string, string> } {
  const crops = new Map<string, MarketCrop>();
  const names = new Map<string, string>();
  for (const section of table?.sections ?? []) {
    for (const row of section.rows) {
      const { key, min, max } = row;
      const named = Array.isArray(row.crop) ? row.crop[0] : undefined;
      if (typeof key !== "string" || !CROP_KEY.test(key) || crops.has(key)) continue;
      if (!named?.name?.eng || typeof min !== "number" || typeof max !== "number") continue;
      if (!(min > 0 && min <= max)) continue;
      const entity = named.ref ? grown.get(named.ref) : undefined;
      const icon = entity?.icon ?? ownIcon(row.icon);
      crops.set(key, {
        id: key,
        ...namesOf(named.name, locale),
        min,
        max,
        ...(entity
          ? {
              entity: {
                id: entity.id,
                kind: entity.kind,
                slug: entity.slug,
                ...(entity.icon ? { icon: entity.icon } : {}),
              },
            }
          : {}),
        ...(icon ? { icon } : {}),
      });
      if (named.name.chs) names.set(`chs:${named.name.chs}`, key);
      names.set(`eng:${named.name.eng.trim().toLowerCase()}`, key);
    }
  }
  return { crops: [...crops.values()], names };
}

function readPeriods(
  windows: readonly WantedWindow[] | null | undefined,
  names: ReadonlyMap<string, string>,
): MarketPeriod[] {
  const keyOf = (name: Localized) =>
    (name.chs ? names.get(`chs:${name.chs}`) : undefined) ??
    names.get(`eng:${(name.eng ?? "").trim().toLowerCase()}`);
  return (windows ?? []).map((window) => {
    const groups: string[][] = [];
    for (const group of window.groups ?? []) {
      const keys = [...new Set((group.crops ?? []).flatMap((name) => keyOf(name) ?? []))];
      if (keys.length > 0 && !groups.some((held) => held.join() === keys.join())) groups.push(keys);
    }
    return { start: window.start, end: window.end, groups };
  });
}

export function wantedGroups(
  periods: readonly MarketPeriod[],
  server: GameServer,
  nowMs: number,
): string[][] {
  const current = periods.find(
    (period) =>
      serverTime(period.start, server) <= nowMs && nowMs <= serverTime(period.end, server),
  );
  return current?.groups ?? [];
}

export function wantedFirst<T extends { id: string }>(
  crops: readonly T[],
  groups: readonly (readonly string[])[],
): T[] {
  const wanted = new Set(groups.flat());
  return [
    ...crops.filter((crop) => wanted.has(crop.id)),
    ...crops.filter((crop) => !wanted.has(crop.id)),
  ];
}

function alwaysStocked(restocks: unknown): boolean {
  const text =
    typeof restocks === "string" ? restocks : ((restocks as Localized | null)?.eng ?? "");
  return text.trim().toLowerCase().startsWith(ALWAYS_STOCKED);
}

function shelfPerDay(rows: readonly { restocks?: unknown }[]): number | undefined {
  for (const row of rows) {
    const text =
      typeof row.restocks === "string" ? row.restocks : ((row.restocks as Localized | null)?.eng ?? "");
    const count = Number(PER_DAY.exec(text)?.[1]);
    if (count > 0) return count;
  }
  return undefined;
}

export function buildMarketCatalog(input: {
  crops: DataTable | null | undefined;
  grown: readonly Grown[];
  stocked: readonly Listed[];
  shops: DataTable | null | undefined;
  wanted: readonly WantedWindow[] | null | undefined;
  locale: Locale;
}): MarketCatalog {
  const { locale } = input;
  const { crops, names } = readCrops(
    input.crops,
    new Map(input.grown.map((entity) => [entity.id, entity])),
    locale,
  );

  const known = new Map(input.stocked.map((entity) => [entity.id, entity]));
  const goods = new Map<string, MarketGood>();
  const sections = (input.shops?.sections ?? [])
    .filter((section) => section.id.startsWith(SHOP_TABLE_PREFIX))
    .sort((a, b) => Number(a.id.endsWith("-offers")) - Number(b.id.endsWith("-offers")));
  for (const section of sections) {
    const shelf = shelfTitle(localize(section.title, locale), locale);
    const perDay = shelfPerDay(section.rows);
    for (const row of section.rows) {
      if (alwaysStocked(row.restocks) || !Array.isArray(row.item)) continue;
      for (const item of row.item) {
        const entity = item.ref ? known.get(item.ref) : undefined;
        if (!entity || goods.has(entity.id)) continue;
        goods.set(entity.id, {
          id: entity.id,
          ...namesOf(entity.name, locale),
          kind: entity.kind,
          ...(entity.icon ? { icon: entity.icon } : {}),
          ...(typeof row.price === "number" ? { price: row.price } : {}),
          shelf,
          ...(perDay ? { perDay } : {}),
        });
      }
    }
  }
  return { crops, goods: [...goods.values()], periods: readPeriods(input.wanted, names) };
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

export function nextBoardChange(ownTurnMs: number, partnerUntil: string | null | undefined, nowMs: number): number {
  const partner = Date.parse(partnerUntil ?? "");
  return partner > nowMs ? partner : ownTurnMs;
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
  goodPrices: Record<string, string>;
}

export const EMPTY_DRAFT: MarketDraft = {
  starCode: "",
  server: "",
  name: "",
  prices: {},
  goods: [],
  goodPrices: {},
};

export type MarketShopItem = string | { id: string; price: number };

export function goodPriceCeiling(good: { price?: number }): number {
  return good.price ? good.price * 2 : MAX_GOOD_PRICE;
}

export function headlinePrice(entry: {
  best: number | null;
  offers?: readonly { price: number }[];
}): number | null {
  return entry.best ?? entry.offers?.[0]?.price ?? null;
}

export type HeldPrices = readonly { id: string; price: number }[];

export function cropPriceFits(crop: MarketCrop, typed: string | undefined, held: HeldPrices = []): boolean {
  const text = (typed ?? "").trim();
  if (!/^\d{1,7}$/.test(text)) return false;
  const price = Number(text);
  return (
    (price >= crop.min && price <= crop.max) ||
    held.some((stored) => stored.id === crop.id && stored.price === price)
  );
}

export interface MarketListingFields {
  starCode: string;
  server: GameServer;
  name: string;
  crops: { id: string; price: number }[];
  shop: MarketShopItem[];
}

export type MarketDraftError =
  | "code"
  | "codeServer"
  | "server"
  | "nameLong"
  | "characters"
  | "mention"
  | "link"
  | "priceMissing"
  | "priceRange"
  | "tooMany"
  | "goodPrice"
  | "wantedMissing"
  | "empty";

export type MarketDraftCheck =
  | { ok: true; listing: MarketListingFields }
  | {
      ok: false;
      error: MarketDraftError;
      crop?: MarketCrop;
      good?: MarketGood;
      missing?: MarketCrop[];
    };

export function missingWanted(
  draft: MarketDraft,
  catalog: MarketCatalog,
  required: readonly string[],
): MarketCrop[] {
  const priced = (id: string) => (draft.prices[id] ?? "").trim() !== "";
  return catalog.crops.filter((crop) => required.includes(crop.id) && !priced(crop.id));
}

export function closestGroup(
  groups: readonly (readonly string[])[],
  prices: Readonly<Record<string, string>>,
): number {
  const overlap = groups.map((group) => group.filter((id) => prices[id] !== undefined).length);
  return Math.max(0, overlap.indexOf(Math.max(...overlap, 0)));
}

export function checkMarketDraft(
  draft: MarketDraft,
  catalog: MarketCatalog,
  required: readonly string[] = [],
  stored?: string | null,
  held: HeldPrices = [],
): MarketDraftCheck {
  if (!isServer(draft.server)) return { ok: false, error: "server" };
  const codeError = starCodeError(draft.starCode, draft.server, stored);
  if (codeError) return { ok: false, error: codeError };
  const starCode = draft.starCode.trim().toUpperCase();
  const name = tidyText(draft.name);
  const nameError = textError(name, FRIEND_NAME_MAX, "nameLong");
  if (nameError) return { ok: false, error: nameError as MarketDraftError };

  const missing = missingWanted(draft, catalog, required);
  if (missing.length > 0) return { ok: false, error: "wantedMissing", missing };
  const crops: MarketListingFields["crops"] = [];
  for (const crop of catalog.crops) {
    const typed = draft.prices[crop.id];
    if (typed === undefined) continue;
    if (!/^\d{1,7}$/.test(typed.trim())) return { ok: false, error: "priceMissing", crop };
    if (!cropPriceFits(crop, typed, held)) return { ok: false, error: "priceRange", crop };
    crops.push({ id: crop.id, price: Number(typed.trim()) });
  }
  const sold = new Map(catalog.goods.map((good) => [good.id, good]));
  const shop: MarketShopItem[] = [];
  for (const id of new Set(draft.goods)) {
    const good = sold.get(id);
    if (!good) continue;
    const typed = (draft.goodPrices[id] ?? "").trim();
    if (typed === "") {
      shop.push(good.price ? { id, price: good.price } : id);
      continue;
    }
    const price = /^\d{1,7}$/.test(typed) ? Number(typed) : 0;
    if (price < 1 || price > goodPriceCeiling(good)) return { ok: false, error: "goodPrice", good };
    shop.push({ id, price });
  }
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

export function keptDeviceToken(current: string, issued: string | null): string {
  return issued ?? current;
}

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
    starCode: readStarCode(text(saved.starCode, 60)),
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
  server: GameServer | null;
  query: string;
}

export function readMarketAddress(params: URLSearchParams): MarketAddress {
  const view = params.get("view");
  const item = params.get("item");
  const server = params.get("server");
  return {
    view: view === "goods" || view === "trading" ? view : "crops",
    item: item && /^[A-Za-z0-9._-]{1,80}$/.test(item) ? item : null,
    share: params.get("share") === "1",
    server: isServer(server) ? server : null,
    query: (params.get("q") ?? "").trim().slice(0, MAX_MARKET_QUERY),
  };
}

export function writeMarketAddress(params: URLSearchParams, address: MarketAddress): void {
  if (address.view !== "crops") params.set("view", address.view);
  else params.delete("view");
  if (address.item) params.set("item", address.item);
  else params.delete("item");
  if (address.share) params.set("share", "1");
  else params.delete("share");
  if (address.server) params.set("server", address.server);
  else params.delete("server");
  if (address.query) params.set("q", address.query);
  else params.delete("q");
}

export function marketItemHref(view: MarketItemView, id: string, server: GameServer): string {
  const params = new URLSearchParams();
  writeMarketAddress(params, { view, item: id, share: false, server, query: "" });
  return `${MARKET_PATH}?${params.toString()}`;
}

export function marketSearchHref(query: string, server: GameServer): string {
  const params = new URLSearchParams();
  writeMarketAddress(params, { view: "crops", item: null, share: false, server, query });
  return `${MARKET_PATH}?${params.toString()}`;
}

export interface MarketHit {
  view: MarketItemView;
  id: string;
  name: string;
  art?: { id: string; kind: EntityKind; icon?: string };
  posted: boolean;
  best?: number;
  planets?: number;
}

export type MarketSearchIndex = readonly NamedEntry<MarketHit>[];

interface PostedCrop {
  id: string;
  name: Localized;
  entity: MarketEntity | null;
  icon?: string | null;
  best: number | null;
  offers?: readonly { price: number }[];
  planets: number;
}

interface PostedGood {
  id: string;
  kind: EntityKind;
  icon?: string;
  name: Localized;
  best?: number | null;
  planets: number;
}

function optionalArt(art: MarketHit["art"]): { art?: MarketHit["art"] } {
  return art ? { art } : {};
}

function artOf(item: { id: string; kind: EntityKind; icon?: string }): MarketHit["art"] {
  return { id: item.id, kind: item.kind, ...(item.icon ? { icon: item.icon } : {}) };
}

function optionalBest(best: number | null | undefined): { best?: number } {
  return typeof best === "number" ? { best } : {};
}

export function buildMarketSearch(input: {
  crops: readonly PostedCrop[];
  goods: readonly PostedGood[];
  catalog?: MarketCatalog;
  locale: Locale;
}): NamedEntry<MarketHit>[] {
  const { locale } = input;
  const entries = new Map<string, NamedEntry<MarketHit>>();
  const add = (item: MarketHit, english: string | undefined) => {
    const key = `${item.view}:${item.id}`;
    if (!entries.has(key)) {
      const both = `${item.name} ${english ?? ""}`;
      entries.set(key, { item, name: normalizeQuery(both), compact: compactText(both) });
    }
  };
  for (const crop of input.crops) {
    add(
      {
        view: "crops",
        id: crop.id,
        name: localize(crop.name, locale),
        ...optionalArt(cropArt(crop)),
        posted: true,
        ...optionalBest(headlinePrice(crop)),
        planets: crop.planets,
      },
      crop.name.eng,
    );
  }
  for (const good of input.goods) {
    add(
      {
        view: "goods",
        id: good.id,
        name: localize(good.name, locale),
        art: artOf(good),
        posted: true,
        ...optionalBest(good.best),
        planets: good.planets,
      },
      good.name.eng,
    );
  }
  for (const crop of input.catalog?.crops ?? []) {
    add(
      {
        view: "crops",
        id: crop.id,
        name: crop.name,
        ...optionalArt(cropArt(crop)),
        posted: false,
      },
      crop.english,
    );
  }
  for (const good of input.catalog?.goods ?? []) {
    add({ view: "goods", id: good.id, name: good.name, art: artOf(good), posted: false }, good.english);
  }
  return [...entries.values()];
}

export function searchMarket(
  index: MarketSearchIndex,
  query: string,
  limit: number = MARKET_SEARCH_LIMIT,
): MarketHit[] {
  if (!normalizeQuery(query)) return [];
  const hits = matchNames(index, query);
  return [...hits.filter((hit) => hit.posted), ...hits.filter((hit) => !hit.posted)].slice(0, limit);
}

export const SHARE_ANCHOR = "list";
export const SHARE_ANCHORS: readonly string[] = [`#${SHARE_ANCHOR}`, "#share"];
export const MARKET_SHARE_HREF = `${MARKET_PATH}#${SHARE_ANCHOR}`;

export const GOOD_SORTS = ["listed", "cheapest", "newest"] as const;
export type GoodSort = (typeof GOOD_SORTS)[number];

export function goodSorts(withPartnerStock: boolean): readonly GoodSort[] {
  return withPartnerStock ? GOOD_SORTS.filter((sort) => sort !== "newest") : GOOD_SORTS;
}

interface SortableGood {
  id: string;
  price: number | null;
  best: number | null;
  planets: number;
  offers: readonly { savedAt: string }[];
}

function newestOffer(good: SortableGood): number {
  return good.offers.reduce((latest, offer) => Math.max(latest, Date.parse(offer.savedAt) || 0), 0);
}

function cheapestPrice(good: SortableGood): number {
  return good.best ?? good.price ?? Number.POSITIVE_INFINITY;
}

export function sortGoods<T extends SortableGood>(goods: readonly T[], sort: GoodSort): T[] {
  const byId = (a: T, b: T) => a.id.localeCompare(b.id);
  if (sort === "cheapest") {
    return [...goods].sort((a, b) => cheapestPrice(a) - cheapestPrice(b) || byId(a, b));
  }
  if (sort === "newest") {
    return [...goods].sort((a, b) => newestOffer(b) - newestOffer(a) || byId(a, b));
  }
  return [...goods].sort((a, b) => b.planets - a.planets || byId(a, b));
}

export function goodKinds(goods: readonly { kind: EntityKind }[]): EntityKind[] {
  return [...new Set(goods.map((good) => good.kind))];
}

export function meterPosition(price: number, min: number, max: number): number {
  if (max <= min) return 1;
  return Math.min(1, Math.max(0, (price - min) / (max - min)));
}

export function stepPrice(typed: string | undefined, crop: MarketCrop, delta: 1 | -1): string {
  const text = (typed ?? "").trim();
  if (!/^\d{1,7}$/.test(text)) return String(delta > 0 ? crop.min : crop.max);
  return String(Math.min(crop.max, Math.max(crop.min, Number(text) + delta)));
}

export function planetStepError(draft: MarketDraft, stored?: string | null): MarketDraftError | null {
  if (!isServer(draft.server)) return "server";
  const codeError = starCodeError(draft.starCode, draft.server, stored);
  if (codeError) return codeError;
  return textError(tidyText(draft.name), FRIEND_NAME_MAX, "nameLong") as MarketDraftError | null;
}

export interface MarketScanRow {
  crop: { id: string; icon?: string | null } | null;
  name: string;
  price: number;
  trend: "up" | "down";
  check: boolean;
}

export interface MarketScan {
  rows: MarketScanRow[];
  readable: boolean;
}

export interface PictureRow {
  cropId: string;
  name: string;
  price: string;
  trend: "up" | "down";
  check: boolean;
}

export function pictureRows(scan: MarketScan, crops: readonly MarketCrop[]): PictureRow[] {
  const known = new Set(crops.map((crop) => crop.id));
  const used = new Set<string>();
  return scan.rows.map((row) => {
    const id = row.crop && known.has(row.crop.id) && !used.has(row.crop.id) ? row.crop.id : "";
    if (id) used.add(id);
    return {
      cropId: id,
      name: row.name,
      price: String(row.price),
      trend: row.trend,
      check: row.check || (row.crop !== null && id === ""),
    };
  });
}

export function cropChoices(crops: readonly MarketCrop[], rows: readonly PictureRow[], at: number): MarketCrop[] {
  const takenElsewhere = new Set(rows.filter((_, index) => index !== at).map((row) => row.cropId));
  return crops.filter((crop) => !takenElsewhere.has(crop.id));
}

export function withCrop(rows: readonly PictureRow[], at: number, cropId: string): PictureRow[] {
  if (cropId !== "" && rows.some((row, index) => index !== at && row.cropId === cropId)) return [...rows];
  return rows.map((row, index) => (index === at ? { ...row, cropId, check: false } : row));
}

export function hasDuplicateCrop(rows: readonly PictureRow[]): boolean {
  const chosen = rows.filter((row) => row.cropId !== "").map((row) => row.cropId);
  return new Set(chosen).size !== chosen.length;
}

export function readTwice(row: PictureRow): boolean {
  return row.cropId === "" && row.check;
}

export function pictureDraft(base: MarketDraft, rows: readonly PictureRow[]): MarketDraft {
  const prices: Record<string, string> = {};
  for (const row of rows) if (row.cropId && !(row.cropId in prices)) prices[row.cropId] = row.price.trim();
  return { ...base, prices };
}
