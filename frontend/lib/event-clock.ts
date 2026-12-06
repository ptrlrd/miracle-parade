import { bannerEnd, type Banner } from "@/lib/banners";
import { nextReset, resetHourUtc, SERVER_UTC_OFFSET, type GameServer } from "@/lib/daily-reset";

export type ClockKind = "banner" | "season" | "market" | "reset";
export type ClockPhase = "ends" | "starts" | "next";

export interface ClockWindow {
  key: string;
  kind: "season" | "market";
  title: string;
  detail?: string;
  start: string;
  end: string;
}

export interface ClockItem {
  key: string;
  kind: ClockKind;
  phase: ClockPhase;
  at: number;
  title?: string;
  detail?: string;
}

export interface ClockSources {
  banners: readonly Banner[];
  windows: readonly ClockWindow[];
}

export type TimeLeft = {
  days: number;
  hours: number;
  minutes: number;
};

const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const MINUTE = 60_000;

export function serverTime(local: string, server: GameServer): number {
  const match = LOCAL_TIME.exec(local);
  if (!match) return Number.NaN;
  const [year, month, day, hour, minute, second] = match.slice(1).map((part) => Number(part ?? 0));
  return (
    Date.UTC(year, month - 1, day, hour, minute, second) - SERVER_UTC_OFFSET[server] * 3_600_000
  );
}

export function timeLeft(ms: number): TimeLeft {
  const minutes = Math.max(0, Math.floor(ms / MINUTE));
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
  };
}

function windowItems(
  windows: readonly ClockWindow[],
  kind: ClockWindow["kind"],
  server: GameServer,
  now: number,
): ClockItem[] {
  const timed = windows
    .filter((window) => window.kind === kind)
    .map((window) => ({
      window,
      start: serverTime(window.start, server),
      end: serverTime(window.end, server),
    }))
    .filter(({ start, end }) => Number.isFinite(start) && Number.isFinite(end) && end > now)
    .sort((a, b) => a.start - b.start);
  const running = timed.filter(({ start }) => start <= now);
  const upcoming = timed.find(({ start }) => start > now);
  const item = (phase: ClockPhase, at: number, window: ClockWindow): ClockItem => ({
    key: `${kind}:${phase}:${window.key}`,
    kind,
    phase,
    at,
    title: window.title,
    detail: window.detail,
  });
  return [
    ...running.map(({ window, end }) => item("ends", end, window)),
    ...(running.length === 0 && upcoming ? [item("starts", upcoming.start, upcoming.window)] : []),
  ];
}

export function clockItems(sources: ClockSources, server: GameServer, now: number): ClockItem[] {
  const banners: ClockItem[] = sources.banners
    .map((banner) => ({
      key: `banner:${banner.name}`,
      kind: "banner" as const,
      phase: "ends" as const,
      at: bannerEnd(banner, server),
      title: banner.name,
      detail: banner.contents,
    }))
    .filter((item) => Number.isFinite(item.at) && item.at > now);
  const reset: ClockItem = {
    key: "reset:daily",
    kind: "reset",
    phase: "next",
    at: nextReset(now, resetHourUtc(server)).getTime(),
  };
  return [
    reset,
    ...banners,
    ...windowItems(sources.windows, "season", server, now),
    ...windowItems(sources.windows, "market", server, now),
  ].sort((a, b) => a.at - b.at);
}
