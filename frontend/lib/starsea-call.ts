import type { Locale } from "@/i18n/locales";
import type { Banner } from "@/lib/banners";
import type { DataCell, DataItem, DataSection, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { normalizeQuery } from "@/lib/search-index";
import {
  type PoolOutcome,
  type PoolRules,
  type RateStatus,
  parseOutcomes,
  parseRateStatus,
  parseRules,
  rateValue,
} from "@/lib/starsea-odds";
import type { Localized } from "@/types/game-data";

export const POOLS_TABLE = "starsea-call-pools";
export const CURRENCIES_TABLE = "currencies";
export const GUARANTEE_CALLS = 10;
export const GUARANTEED_PAYOUT = 20;
export const MAX_CALLS = 99_999;
export const MAX_HELD = 999_999;
export const MAX_UNDO = 30;

const POOL_SECTION = /^pool-(\w+)$/;
const SPROUT = "Lucasprout";
const WHISTLE_NAME = { curio: "Curio Sea Whistle", sea: "Sea Whistle" } as const;

export type PoolKind = "direct" | "payout";
export type Whistle = keyof typeof WHISTLE_NAME;
export type Guarantee = "outfit" | "furniture" | "payout";

export interface PoolPiece {
  key: string;
  name: string;
  quality: string;
  amount: number;
  duplicate?: number;
  price?: number;
  icon?: string;
  dropRate?: number;
  duplicateValue?: number;
  rateStatus?: RateStatus;
  rateBasis?: string;
}

export interface Payout {
  amount: number;
  chance: number;
}

export interface ExchangeItem {
  key: string;
  name: string;
  quality: string;
  amount: number;
  price: number;
  icon?: string;
}

export interface CallPool {
  id: string;
  anchor: string;
  name: string;
  nameEng: string;
  kind: PoolKind;
  whistle: Whistle;
  guarantee: Guarantee | null;
  currency: string;
  currencyKey: string;
  pieces: PoolPiece[];
  payouts: Payout[];
  exchange: ExchangeItem[];
  averagePayout: number | null;
  rules: PoolRules | null;
  ratesSource: string | null;
  outcomes: PoolOutcome[];
}

export interface WhistleCost {
  name: string | null;
  sprouts: number | null;
}

export interface CallCosts {
  sprout: string | null;
  curio: WhistleCost;
  sea: WhistleCost;
}

export const NO_COSTS: CallCosts = {
  sprout: null,
  curio: { name: null, sprouts: null },
  sea: { name: null, sprouts: null },
};

function firstItem(cell: DataCell): DataItem | undefined {
  return Array.isArray(cell) ? cell[0] : undefined;
}

function text(cell: DataCell, locale: Locale): string {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? localize(cell, locale) : "";
}

function count(cell: DataCell): number | undefined {
  return typeof cell === "number" && Number.isFinite(cell) && cell >= 0 ? cell : undefined;
}

function itemKey(item: DataItem): string {
  return item.ref ?? `name:${item.name.eng ?? Object.values(item.name)[0] ?? ""}`;
}

function hasColumn(section: DataSection, key: string): boolean {
  return section.columns.some((column) => column.key === key);
}

export function averagePayout(payouts: Payout[]): number | null {
  const weight = payouts.reduce((sum, payout) => sum + payout.chance, 0);
  if (weight <= 0) return null;
  return payouts.reduce((sum, payout) => sum + payout.amount * payout.chance, 0) / weight;
}

function exchangeOf(section: DataSection | undefined, locale: Locale) {
  const items: ExchangeItem[] = [];
  let currency: Localized | undefined;
  for (const row of section?.rows ?? []) {
    const item = firstItem(row.item);
    const price = count(row.price);
    if (!item || price === undefined) continue;
    currency ??= firstItem(row.currency)?.name;
    items.push({
      key: itemKey(item),
      name: localize(item.name, locale),
      quality: text(row.quality, locale),
      amount: item.qty ?? 1,
      price,
    });
  }
  return { items, currency };
}

function guaranteeOf(kind: PoolKind, section: DataSection): Guarantee | null {
  if (kind === "payout") return "payout";
  const ref = firstItem(section.rows[0]?.item)?.ref ?? "";
  if (ref.startsWith("clothing.")) return "outfit";
  if (ref.startsWith("furniture.")) return "furniture";
  return null;
}

export function buildPools(table: DataTable | null, locale: Locale): CallPool[] {
  const sections = table?.sections ?? [];
  const pools: CallPool[] = [];
  for (const section of sections) {
    const id = POOL_SECTION.exec(section.id)?.[1];
    if (!id || section.rows.length === 0) continue;
    const kind: PoolKind = hasColumn(section, "duplicate") ? "direct" : "payout";
    const exchange = exchangeOf(
      sections.find((other) => other.id === `exchange-${id}`),
      locale,
    );
    const priceOf = new Map(exchange.items.map((item) => [item.key, item.price]));
    const pieces: PoolPiece[] = [];
    const payouts: Payout[] = [];
    for (const row of section.rows) {
      const item = firstItem(row.item);
      if (!item) continue;
      const amount = count(row.qty) ?? item.qty ?? 1;
      if (kind === "payout") {
        const chance = count(row.chance);
        if (chance !== undefined) payouts.push({ amount, chance });
        continue;
      }
      const key = itemKey(item);
      const duplicate = count(row.duplicate);
      const price = priceOf.get(key);
      const dropRate = rateValue(row.dropRate);
      const duplicateValue = count(row.duplicateValue) ?? duplicate;
      const rateStatus = parseRateStatus(row.rateStatus);
      const rateBasis = typeof row.rateBasis === "string" && row.rateBasis ? row.rateBasis : undefined;
      pieces.push({
        key,
        name: localize(item.name, locale),
        quality: text(row.quality, locale),
        amount,
        ...(duplicate === undefined ? {} : { duplicate }),
        ...(price === undefined ? {} : { price }),
        ...(dropRate === undefined ? {} : { dropRate }),
        ...(duplicateValue === undefined ? {} : { duplicateValue }),
        ...(rateStatus ? { rateStatus } : {}),
        ...(rateBasis ? { rateBasis } : {}),
      });
    }
    const outcomes = parseOutcomes(section.outcomes);
    const weighted: Payout[] =
      outcomes.length > 0 ? outcomes.map((outcome) => ({ amount: outcome.amount, chance: outcome.dropRate })) : payouts;
    const paid = kind === "payout" ? firstItem(section.rows[0]?.item)?.name : undefined;
    const currency = exchange.currency ?? paid;
    pools.push({
      id,
      anchor: section.id,
      name: localize(section.title, locale),
      nameEng: section.title.eng ?? "",
      kind,
      whistle: kind === "direct" ? "curio" : "sea",
      guarantee: guaranteeOf(kind, section),
      currency: localize(currency, locale),
      currencyKey: currency?.eng ?? localize(currency, locale),
      pieces,
      payouts,
      exchange: exchange.items,
      averagePayout: averagePayout(weighted),
      rules: parseRules(section.rules),
      ratesSource: typeof section.ratesSource === "string" && section.ratesSource ? section.ratesSource : null,
      outcomes,
    });
  }
  return pools;
}

export function buildCosts(table: DataTable | null, locale: Locale): CallCosts {
  const names = new Map<string, string>();
  const rates = new Map<string, number>();
  for (const section of table?.sections ?? []) {
    for (const row of section.rows) {
      const listed = firstItem(row.name)?.name;
      if (listed?.eng) names.set(listed.eng, localize(listed, locale));
      const from = firstItem(row.from)?.name.eng;
      const rate = count(row.rate);
      if (from && rate !== undefined && firstItem(row.to)?.name.eng === SPROUT) rates.set(from, rate);
    }
  }
  const whistle = (key: Whistle): WhistleCost => ({
    name: names.get(WHISTLE_NAME[key]) ?? null,
    sprouts: rates.get(WHISTLE_NAME[key]) ?? null,
  });
  return { sprout: names.get(SPROUT) ?? null, curio: whistle("curio"), sea: whistle("sea") };
}

export function poolBanner(pool: CallPool, banners: Banner[]): Banner | undefined {
  const wanted = normalizeQuery(pool.nameEng);
  if (!wanted) return undefined;
  return banners.find((banner) => normalizeQuery(banner.name).includes(wanted));
}

export interface PayoutPlan {
  picked: number;
  cost: number;
  need: number;
  calls: number | null;
}

export function payoutPlan(pool: CallPool, held: number, want: readonly string[]): PayoutPlan {
  const picked = pool.exchange.filter((item) => want.includes(item.key));
  const cost = picked.reduce((sum, item) => sum + item.price, 0);
  const need = Math.max(0, cost - held);
  const calls = pool.averagePayout === null ? null : Math.ceil(need / pool.averagePayout);
  return { picked: picked.length, cost, need, calls };
}

export interface CollectionSummary {
  owned: number;
  missing: PoolPiece[];
  cost: number;
  unpriced: number;
}

export function collectionSummary(pool: CallPool, owned: readonly string[]): CollectionSummary {
  const missing = pool.pieces.filter((piece) => !owned.includes(piece.key));
  return {
    owned: pool.pieces.length - missing.length,
    missing,
    cost: missing.reduce((sum, piece) => sum + (piece.price ?? 0), 0),
    unpriced: missing.filter((piece) => piece.price === undefined).length,
  };
}

export interface CallLog {
  calls: number;
  since: number;
  past: [number, number][];
  want: string[];
  owned: string[];
}

export interface Tracker {
  pools: Record<string, CallLog>;
  held: Record<string, number>;
}

export const EMPTY_LOG: CallLog = Object.freeze({
  calls: 0,
  since: 0,
  past: [],
  want: [],
  owned: [],
}) as CallLog;

export const EMPTY_TRACKER: Tracker = Object.freeze({ pools: {}, held: {} }) as Tracker;

function whole(value: unknown, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(0, Math.floor(value)))
    : 0;
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && item !== ""))].slice(
    0,
    200,
  );
}

function parseLog(value: unknown): CallLog {
  if (!value || typeof value !== "object") return EMPTY_LOG;
  const data = value as Partial<Record<keyof CallLog, unknown>>;
  const past = Array.isArray(data.past) ? data.past : [];
  return {
    calls: whole(data.calls, MAX_CALLS),
    since: whole(data.since, GUARANTEE_CALLS - 1),
    past: past
      .filter((entry): entry is unknown[] => Array.isArray(entry) && entry.length === 2)
      .map((entry): [number, number] => [whole(entry[0], MAX_CALLS), whole(entry[1], GUARANTEE_CALLS - 1)])
      .slice(-MAX_UNDO),
    want: strings(data.want),
    owned: strings(data.owned),
  };
}

export function parseTracker(raw: string | null): Tracker {
  if (!raw) return EMPTY_TRACKER;
  try {
    const data = JSON.parse(raw) as { pools?: unknown; held?: unknown } | null;
    if (!data || typeof data !== "object") return EMPTY_TRACKER;
    const pools: Record<string, CallLog> = {};
    if (data.pools && typeof data.pools === "object") {
      for (const [id, log] of Object.entries(data.pools).slice(0, 100)) pools[id] = parseLog(log);
    }
    const held: Record<string, number> = {};
    if (data.held && typeof data.held === "object") {
      for (const [key, amount] of Object.entries(data.held).slice(0, 100)) {
        held[key] = whole(amount, MAX_HELD);
      }
    }
    return { pools, held };
  } catch {
    return EMPTY_TRACKER;
  }
}

function remember(log: CallLog): [number, number][] {
  return [...log.past, [log.calls, log.since] as [number, number]].slice(-MAX_UNDO);
}

export function addCalls(log: CallLog, amount: number): CallLog {
  const calls = Math.min(MAX_CALLS, log.calls + amount);
  if (calls === log.calls) return log;
  return {
    ...log,
    calls,
    since: (log.since + (calls - log.calls)) % GUARANTEE_CALLS,
    past: remember(log),
  };
}

export function setSince(log: CallLog, since: number): CallLog {
  const next = Math.min(GUARANTEE_CALLS - 1, Math.max(0, Math.floor(since)));
  return next === log.since ? log : { ...log, since: next, past: remember(log) };
}

export function clearCalls(log: CallLog): CallLog {
  return log.calls === 0 && log.since === 0 ? log : { ...log, calls: 0, since: 0, past: remember(log) };
}

export function undoCalls(log: CallLog): CallLog {
  const last = log.past[log.past.length - 1];
  if (!last) return log;
  return { ...log, calls: last[0], since: last[1], past: log.past.slice(0, -1) };
}

export function untilGuarantee(since: number): number {
  return GUARANTEE_CALLS - since;
}

export function toggleKey(keys: readonly string[], key: string): string[] {
  return keys.includes(key) ? keys.filter((other) => other !== key) : [...keys, key];
}

export function readPoolChoice(params: URLSearchParams): string {
  return (params.get("pool") ?? "").slice(0, 20);
}

export function writePoolChoice(params: URLSearchParams, id: string): void {
  if (id) params.set("pool", id);
  else params.delete("pool");
}
