import { SERVER_UTC_OFFSET, type GameServer } from "@/lib/daily-reset";

export const HOUR_MS = 3_600_000;

export interface ClockMoment {
  year: number;
  month: number;
  day: number;
  hour: number;
}

function shifted(nowMs: number, server: GameServer): Date {
  return new Date(nowMs + SERVER_UTC_OFFSET[server] * HOUR_MS);
}

export function serverMoment(nowMs: number, server: GameServer): ClockMoment {
  const at = shifted(nowMs, server);
  return {
    year: at.getUTCFullYear(),
    month: at.getUTCMonth() + 1,
    day: at.getUTCDate(),
    hour: at.getUTCHours(),
  };
}

export function serverTimeText(nowMs: number, server: GameServer, lang: string): string {
  return new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
    shifted(nowMs, server),
  );
}
