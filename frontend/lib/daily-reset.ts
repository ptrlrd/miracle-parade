export const SERVERS = ["america", "europe", "asia", "tw"] as const;
export type GameServer = (typeof SERVERS)[number];

export const SERVER_UTC_OFFSET: Record<GameServer, number> = {
  america: -5,
  europe: 1,
  asia: 8,
  tw: 8,
};

export const RESET_LOCAL_HOUR = 6;
export const DEFAULT_SERVER: GameServer = "america";

const DAY = 86_400;

export function isServer(value: unknown): value is GameServer {
  return (SERVERS as readonly unknown[]).includes(value);
}

export function resetHourUtc(server: GameServer): number {
  return (((RESET_LOCAL_HOUR - SERVER_UTC_OFFSET[server]) % 24) + 24) % 24;
}

export const RESET_HOUR_UTC = resetHourUtc(DEFAULT_SERVER);

export function guessServer(utcOffsetHours: number): GameServer {
  if (utcOffsetHours <= -3) return "america";
  if (utcOffsetHours <= 4.5) return "europe";
  return "asia";
}

export function secondsUntilReset(nowMs: number, resetHour: number = RESET_HOUR_UTC): number {
  const now = Math.floor(nowMs / 1000);
  const sinceMidnight = ((now % DAY) + DAY) % DAY;
  const left = (resetHour * 3600 - sinceMidnight + DAY) % DAY;
  return left === 0 ? DAY : left;
}

export function nextReset(nowMs: number, resetHour: number = RESET_HOUR_UTC): Date {
  return new Date((Math.floor(nowMs / 1000) + secondsUntilReset(nowMs, resetHour)) * 1000);
}

export function gameDay(nowMs: number, resetHour: number = RESET_HOUR_UTC): string {
  return new Date(nowMs - resetHour * 3_600_000).toISOString().slice(0, 10);
}

export function countdown(seconds: number): string {
  const part = (value: number) => String(value).padStart(2, "0");
  return `${part(Math.floor(seconds / 3600))}:${part(Math.floor((seconds % 3600) / 60))}:${part(seconds % 60)}`;
}
