import { SERVER_UTC_OFFSET, type GameServer } from "@/lib/daily-reset";
import type { Localized } from "@/types/game-data";

export const DASHBOARD_RANGES = [7, 30, 0] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

export interface PricePoint {
  window: string;
  min: number;
  median: number;
  max: number;
  planets: number;
}

export interface MarketDashboard {
  now: string;
  server: GameServer;
  days: DashboardRange;
  headline: {
    live: Record<GameServer, number>;
    planetsLastDay: number;
    openReports: number;
    hidden: number;
  };
  crops: { id: string; name: Localized }[];
  crop: string | null;
  points: PricePoint[];
  wanted: { item: string; points: PricePoint[] }[];
  daily: { day: string; planets: Record<GameServer, number> }[];
  goods: {
    item: string;
    name: Localized;
    sightings: number;
    priced: number;
    average: number | null;
    catalog: number | null;
  }[];
}

const HOUR_MS = 3_600_000;
const STEPS = [1, 2, 2.5, 5, 10];

export function niceStep(span: number, ticks: number): number {
  const rough = Math.max(span, 1) / Math.max(ticks, 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = STEPS.find((each) => each * power >= rough) ?? 10;
  return Math.max(1, step * power);
}

export function axisTicks(low: number, high: number, ticks = 4): number[] {
  const step = niceStep(high - low, ticks);
  const first = Math.floor(low / step) * step;
  const last = Math.ceil(high / step) * step;
  const out: number[] = [];
  for (let value = first; value <= last + step / 2; value += step) out.push(value);
  return out.length > 1 ? out : [first, first + step];
}

export function serverClock(iso: string, server: GameServer): Date {
  return new Date(Date.parse(iso) + SERVER_UTC_OFFSET[server] * HOUR_MS);
}

export function timePositions(stamps: readonly string[], width: number): number[] {
  const times = stamps.map((stamp) => Date.parse(stamp));
  const first = Math.min(...times);
  const span = Math.max(...times) - first;
  if (stamps.length === 1 || span <= 0) return times.map(() => width / 2);
  return times.map((time) => ((time - first) / span) * width);
}

export function dayTickIndexes(labels: readonly string[], most: number): number[] {
  const starts = labels.flatMap((label, at) => (at === 0 || labels[at - 1] !== label ? [at] : []));
  const every = Math.max(1, Math.ceil(starts.length / Math.max(most, 1)));
  return starts.filter((_, at) => at % every === 0);
}

export function dailyTotal(planets: Record<string, number>): number {
  return Object.values(planets).reduce((sum, count) => sum + count, 0);
}
