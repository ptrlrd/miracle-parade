export type RateStatus = "confirmed" | "derived";

export interface RateTier {
  key: string;
  qualities?: string[];
  amounts?: number[];
  baseRate: number;
  overallRate?: number;
  status?: RateStatus;
  basis?: string;
}

export interface PoolGuarantee {
  window: number;
  unit: "call" | "production";
  tiers: string[];
}

export interface CurrencyRule {
  name: string;
  expires: boolean;
}

export interface SpecificPieceRule {
  quality: string;
  overallRate: number;
  individualGuarantee: boolean;
  status?: RateStatus;
}

export interface PoolRules {
  status: RateStatus;
  basis?: string;
  callCurrency?: string;
  guarantee?: PoolGuarantee;
  tiers: RateTier[];
  duplicateCurrency?: CurrencyRule;
  payoutCurrency?: CurrencyRule;
  specificPiece?: SpecificPieceRule;
}

export interface PoolOutcome {
  amount: number;
  dropRate: number;
  rateStatus: RateStatus;
}

export interface OddsPiece {
  dropRate?: number;
  duplicateValue?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function percent(value: unknown): number | undefined {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
    ? value
    : undefined;
}

function whole(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : undefined;
}

export function parseRateStatus(value: unknown): RateStatus | undefined {
  return value === "confirmed" || value === "derived" ? value : undefined;
}

function textOf(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function textList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value.filter(
    (entry): entry is string => typeof entry === "string",
  );
  return list.length === value.length ? list : undefined;
}

function amountList(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value
    .map(whole)
    .filter((entry): entry is number => entry !== undefined);
  return list.length === value.length ? list : undefined;
}

function parseTier(value: unknown): RateTier | null {
  if (!isRecord(value)) return null;
  const key = textOf(value.key);
  const baseRate = percent(value.baseRate);
  if (!key || baseRate === undefined) return null;
  const overallRate = percent(value.overallRate);
  const qualities = textList(value.qualities);
  const amounts = amountList(value.amounts);
  const status = parseRateStatus(value.status);
  const basis = textOf(value.basis);
  return {
    key,
    baseRate,
    ...(qualities ? { qualities } : {}),
    ...(amounts ? { amounts } : {}),
    ...(overallRate === undefined ? {} : { overallRate }),
    ...(status ? { status } : {}),
    ...(basis ? { basis } : {}),
  };
}

function parseCurrency(value: unknown): CurrencyRule | undefined {
  if (!isRecord(value)) return undefined;
  const name = textOf(value.name);
  return name ? { name, expires: value.expires === true } : undefined;
}

function parseGuarantee(value: unknown): PoolGuarantee | undefined {
  if (!isRecord(value)) return undefined;
  const window = whole(value.window);
  const tiers = textList(value.tiers);
  if (!window || !tiers) return undefined;
  return {
    window,
    unit: value.unit === "production" ? "production" : "call",
    tiers,
  };
}

function parseSpecificPiece(value: unknown): SpecificPieceRule | undefined {
  if (!isRecord(value)) return undefined;
  const quality = textOf(value.quality);
  const overallRate = percent(value.overallRate);
  if (!quality || overallRate === undefined) return undefined;
  const status = parseRateStatus(value.status);
  return {
    quality,
    overallRate,
    individualGuarantee: value.individualGuarantee === true,
    ...(status ? { status } : {}),
  };
}

export function parseRules(value: unknown): PoolRules | null {
  if (!isRecord(value) || !Array.isArray(value.tiers)) return null;
  const tiers = value.tiers
    .map(parseTier)
    .filter((tier): tier is RateTier => tier !== null);
  if (tiers.length === 0) return null;
  const basis = textOf(value.basis);
  const callCurrency = textOf(value.callCurrency);
  const guarantee = parseGuarantee(value.guarantee);
  const duplicateCurrency = parseCurrency(value.duplicateCurrency);
  const payoutCurrency = parseCurrency(value.payoutCurrency);
  const specificPiece = parseSpecificPiece(value.specificPiece);
  return {
    status: parseRateStatus(value.status) ?? "derived",
    tiers,
    ...(basis ? { basis } : {}),
    ...(callCurrency ? { callCurrency } : {}),
    ...(guarantee ? { guarantee } : {}),
    ...(duplicateCurrency ? { duplicateCurrency } : {}),
    ...(payoutCurrency ? { payoutCurrency } : {}),
    ...(specificPiece ? { specificPiece } : {}),
  };
}

export function parseOutcomes(value: unknown): PoolOutcome[] {
  if (!Array.isArray(value)) return [];
  const outcomes: PoolOutcome[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const amount = whole(entry.amount);
    const dropRate = percent(entry.dropRate);
    if (amount === undefined || dropRate === undefined) continue;
    outcomes.push({
      amount,
      dropRate,
      rateStatus: parseRateStatus(entry.rateStatus) ?? "derived",
    });
  }
  return outcomes;
}

export function rateValue(cell: unknown): number | undefined {
  return percent(cell);
}

export function formatRate(rate: number): string {
  return `${rate.toFixed(4)}%`;
}

export function duplicateYield(
  pieces: readonly (OddsPiece & { key: string })[],
  duplicates: Readonly<Record<string, number>>,
): number {
  return pieces.reduce((sum, piece) => {
    const count = duplicates[piece.key];
    if (!piece.duplicateValue || !Number.isFinite(count) || count <= 0)
      return sum;
    return sum + piece.duplicateValue * Math.floor(count);
  }, 0);
}

export function baseRateChance(dropRate: number, calls: number): number {
  if (!(dropRate > 0) || !(calls > 0)) return 0;
  if (dropRate >= 100) return 1;
  return 1 - Math.pow(1 - dropRate / 100, Math.floor(calls));
}

export function chanceWithGuarantee(
  baseRate: number,
  window: number,
  calls: number,
  since = 0,
): number {
  const left = Math.max(1, window - Math.max(0, Math.floor(since)));
  if (Math.floor(calls) >= left) return 1;
  return baseRateChance(baseRate, calls);
}

export function expectedYield(outcomes: readonly PoolOutcome[]): number | null {
  const weight = outcomes.reduce((sum, outcome) => sum + outcome.dropRate, 0);
  if (weight <= 0) return null;
  return outcomes.reduce(
    (sum, outcome) => sum + (outcome.amount * outcome.dropRate) / 100,
    0,
  );
}

export function expectedYieldOf(
  outcomes: readonly PoolOutcome[],
  productions: number,
): number | null {
  const each = expectedYield(outcomes);
  return each === null || !(productions >= 0) ? null : each * productions;
}
