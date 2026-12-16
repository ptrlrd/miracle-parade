import type { GameServer } from "@/lib/daily-reset";

export const STAR_CODE_LETTERS = "2346789ABCDEFGHIJKMNPQRTUVWXYZ";
export const STAR_CODE_INPUT_MAX = 60;
export const LOOKUP_POLL_MS = 5000;

const PREFIX_SERVERS = {
  USA: "america",
  EUR: "europe",
  ASIA: "asia",
  THM: "tw",
} as const satisfies Record<string, GameServer>;

const PUBLIC_SERVERS: Record<string, GameServer> = {
  us: "america",
  eu: "europe",
  asia: "asia",
  cht: "tw",
};

export function siteServer(publicServer: string | null | undefined): GameServer | null {
  return (publicServer && PUBLIC_SERVERS[publicServer]) || null;
}

const STAR_CODE = new RegExp(`^(USA|EUR|ASIA|THM)-?([${STAR_CODE_LETTERS}]{6,10})$`);

export interface StarCode {
  code: string;
  server: GameServer;
}

export function readStarCode(typed: string): StarCode | null {
  if (typed.length > STAR_CODE_INPUT_MAX) return null;
  const match = STAR_CODE.exec(typed.toUpperCase().replace(/\s+/g, ""));
  if (!match) return null;
  const [, prefix, rest] = match as unknown as [string, keyof typeof PREFIX_SERVERS, string];
  return { code: `${prefix}-${rest}`, server: PREFIX_SERVERS[prefix] };
}

export const LOOKUP_WHYS = [
  "shape",
  "not_found",
  "door",
  "revoked",
  "server",
  "day",
  "down",
  "later",
  "cooldown",
  "many",
  "failed",
] as const;
export type LookupWhy = (typeof LOOKUP_WHYS)[number];

export function lookupWhy(why: unknown): LookupWhy {
  return (LOOKUP_WHYS as readonly unknown[]).includes(why) ? (why as LookupWhy) : "failed";
}

export function refusalWhy(status: number): LookupWhy {
  if (status === 429) return "cooldown";
  if (status === 409) return "many";
  return "failed";
}

export type LookupStatus = "queued" | "running" | "ok" | "failed";

export interface LookupCrop {
  item_id: number | null;
  key: string;
  coin: number | null;
  pct: number | null;
  name: string | null;
  icon: string | null;
}

export interface LookupPlanet {
  id: string;
  server: string;
  code: string;
  name: string;
  current: boolean;
  glenn: { count: number; items: { item_id: number | null; key: string; price: number | null }[] };
  greenmarket: { open: boolean; crops: LookupCrop[] };
  resets: { glenn: number; prices: number };
  saved_at: number;
}

export interface LookupJob {
  id: number;
  code: string | null;
  server: string | null;
  status: LookupStatus;
  why: string | null;
  position: number;
  wait_s?: number | null;
  paused?: boolean;
  planet: LookupPlanet | null;
  token?: string;
}

export function lookupFinished(job: LookupJob): boolean {
  return job.status === "ok" || job.status === "failed";
}
