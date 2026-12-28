import { isServer, type GameServer } from "@/lib/daily-reset";
import { cleanStarCode, starCodeServer } from "@/lib/friend-card";

export const PARTNER_SITE = "https://glennsgoods.com";
export const SCAN_POLL_MS = 3_000;
export const STALE_POSTS_MS = 2 * 3_600_000;

export const SCAN_REASONS = [
  "noPrices",
  "closed",
  "gone",
  "shape",
  "busy",
  "daily",
  "down",
  "full",
  "lost",
  "limit",
  "limitDay",
] as const;
export type ScanReason = (typeof SCAN_REASONS)[number];

export interface PlanetScanRun {
  starCode: string;
  server: string;
  state: "waiting" | "working" | "done" | "failed" | "stopped";
  reason: string | null;
  retryAt: string | null;
  position: number | null;
  waitSeconds: number | null;
  paused: boolean;
  slow: boolean;
  keep: boolean;
}

export interface PlanetKeep {
  starCode: string;
  until: string;
  missed: boolean;
  ended: boolean;
}

export interface PlanetScanState {
  available: boolean;
  keepDays: number;
  scan: PlanetScanRun | null;
  keep: PlanetKeep | null;
}

export interface PriceScan {
  by: string;
  url: string;
  scannedAt: string;
  cropsUntil: string;
  stockCount: number | null;
  stockUntil: string;
}

export interface PriceSource {
  source: "scanned" | "player";
  scan: PriceScan | null;
}

export interface OfficialPost {
  name: string;
  price: number | null;
  starCode: string | null;
  item: { id: string; kind: string; slug: string; name: Record<string, string>; icon: string | null } | null;
}

export interface OfficialPosts {
  server: string;
  readAt: string | null;
  posts: OfficialPost[];
}

export function isScanning(scan: PlanetScanRun | null | undefined): boolean {
  return scan?.state === "waiting" || scan?.state === "working";
}

export function scanReason(reason: string | null): ScanReason {
  return SCAN_REASONS.find((known) => known === reason) ?? "down";
}

export function failedScan(starCode: string, reason: ScanReason, retryAtMs: number): PlanetScanRun {
  return {
    starCode,
    server: starCodeServer(starCode) ?? "",
    state: "failed",
    reason,
    retryAt: new Date(retryAtMs).toISOString(),
    position: null,
    waitSeconds: null,
    paused: false,
    slow: false,
    keep: false,
  };
}

export function shownWait(seconds: number | null): { unit: "seconds" | "minutes"; value: number } | null {
  if (seconds === null || seconds <= 0) return null;
  const rounded = Math.ceil(seconds / 10) * 10;
  return rounded < 60
    ? { unit: "seconds", value: rounded }
    : { unit: "minutes", value: Math.ceil(seconds / 60) };
}

export function minutesUntil(retryAt: string | null, nowMs: number): number {
  const at = retryAt === null ? NaN : Date.parse(retryAt);
  return Number.isNaN(at) ? 0 : Math.max(0, Math.ceil((at - nowMs) / 60_000));
}

export function mayScanAgain(reason: ScanReason): boolean {
  return reason !== "daily" && reason !== "limitDay";
}

export type ScanWarning =
  | { kind: "otherServer"; server: GameServer; saved: GameServer }
  | { kind: "replacesOther"; code: string }
  | { kind: "replacesTyped" };

export function scanWarnings(
  typed: string,
  savedServer: string,
  listing: ({ starCode: string; crops: readonly unknown[] } & PriceSource) | null,
): ScanWarning[] {
  const code = cleanStarCode(typed);
  if (code === null) return [];
  const server = starCodeServer(code);
  const warnings: ScanWarning[] = [];
  if (server && isServer(savedServer) && server !== savedServer) {
    warnings.push({ kind: "otherServer", server, saved: savedServer });
  }
  if (listing && listing.starCode !== code) {
    warnings.push({ kind: "replacesOther", code: listing.starCode });
  } else if (listing && listing.source === "player" && listing.crops.length > 0) {
    warnings.push({ kind: "replacesTyped" });
  }
  return warnings;
}

export function typedPrices(prices: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(prices).filter(([, price]) => price.trim() !== ""));
}

export function holdsPrices(
  prices: Readonly<Record<string, string>>,
  held: readonly { id: string; price: number }[],
): boolean {
  if (held.length === 0) return false;
  const typed = typedPrices(prices);
  return (
    Object.keys(typed).length === held.length &&
    held.every((crop) => Number(typed[crop.id]) === crop.price)
  );
}

export function mergeLoadedScan(
  shown: PlanetScanRun | null,
  loaded: PlanetScanRun | null,
): PlanetScanRun | null {
  return loaded?.state === "done" ? (shown?.state === "done" ? shown : null) : loaded;
}
