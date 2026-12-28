import type { Locale } from "@/i18n/locales";
import type { DataCell, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export const EVENTS_TABLE = "events";
export const GAME_ZONE = "Asia/Singapore";

const GAME_OFFSET_HOURS = 8;
const DAY_MS = 86_400_000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export type GameEventKind = "event" | "web" | "creation" | "banner" | "season";
export type GameEventPhase = "live" | "upcoming" | "ended";

export interface EventStage {
  name: string;
  start: number;
  end: number;
}

export interface GameEvent {
  id: string;
  kind: GameEventKind;
  name: string;
  start: number | null;
  end: number | null;
  untilClaimed: boolean;
  rewards: string;
  href: string | null;
  stages: EventStage[];
}

export interface TimelineRange {
  from: number;
  to: number;
}

function isLocalized(cell: unknown): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

export function gameTime(value: unknown, endOfDay = false): number | null {
  if (typeof value !== "string") return null;
  if (DATE_ONLY.test(value)) {
    const midnight = Date.parse(`${value}T00:00:00Z`) - GAME_OFFSET_HOURS * 3_600_000;
    return endOfDay ? midnight + DAY_MS - 1000 : midnight;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function readStages(cell: DataCell | unknown, locale: Locale): EventStage[] {
  if (!Array.isArray(cell)) return [];
  return cell.flatMap((stage: unknown) => {
    if (typeof stage !== "object" || stage === null) return [];
    const { name, start, end } = stage as Record<string, unknown>;
    const from = gameTime(start);
    const to = gameTime(end, true);
    return isLocalized(name) && from !== null && to !== null
      ? [{ name: localize(name, locale), start: from, end: to }]
      : [];
  });
}

export function readGameEvents(table: DataTable | null, locale: Locale): GameEvent[] {
  const rows = table?.sections.find((section) => section.id === EVENTS_TABLE)?.rows ?? [];
  return rows.flatMap((row) => {
    const raw = row as Record<string, unknown>;
    if (typeof raw.id !== "string" || !isLocalized(raw.name)) return [];
    const kind = raw.kind === "web" || raw.kind === "creation" ? raw.kind : "event";
    return [
      {
        id: raw.id,
        kind,
        name: localize(raw.name, locale),
        start: gameTime(raw.start),
        end: gameTime(raw.end, true),
        untilClaimed: raw.untilClaimed === "yes",
        rewards: isLocalized(raw.rewards) ? localize(raw.rewards, locale) : "",
        href: typeof raw.href === "string" ? raw.href : null,
        stages: readStages(raw.stages, locale),
      },
    ];
  });
}

export function lastMoment(event: GameEvent): number | null {
  const ends = [event.end, ...event.stages.map((stage) => stage.end)].filter(
    (end): end is number => end !== null,
  );
  return ends.length > 0 ? Math.max(...ends) : null;
}

export function eventPhase(event: GameEvent, now: number): GameEventPhase {
  if (event.start !== null && event.start > now) return "upcoming";
  const last = lastMoment(event);
  return last !== null && last < now ? "ended" : "live";
}

export function timelineRange(events: readonly GameEvent[], now: number, ahead = 90): TimelineRange {
  const from = now - 21 * DAY_MS;
  const ends = events.flatMap((event) => {
    const last = lastMoment(event);
    return last !== null && last > now ? [last] : [];
  });
  const to = Math.min(Math.max(now + 30 * DAY_MS, ...ends) + 3 * DAY_MS, now + ahead * DAY_MS);
  return { from, to };
}

export function weekTicks({ from, to }: TimelineRange): number[] {
  const start = new Date(from);
  const monday = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const offset = (new Date(monday).getUTCDay() + 6) % 7;
  const ticks: number[] = [];
  for (let at = monday - offset * DAY_MS + 7 * DAY_MS; at < to; at += 7 * DAY_MS) {
    if (at > from) ticks.push(at);
  }
  return ticks;
}

export function shownOnTimeline(event: GameEvent, range: TimelineRange): boolean {
  const end = lastMoment(event) ?? range.to;
  return (event.start ?? range.from) < range.to && end > range.from;
}

export function sortEvents(events: readonly GameEvent[], now: number): GameEvent[] {
  const rank: Record<GameEventPhase, number> = { live: 0, upcoming: 1, ended: 2 };
  return [...events].sort((a, b) => {
    const phase = rank[eventPhase(a, now)] - rank[eventPhase(b, now)];
    if (phase !== 0) return phase;
    const endA = lastMoment(a) ?? Infinity;
    const endB = lastMoment(b) ?? Infinity;
    return eventPhase(a, now) === "ended" ? endB - endA : endA - endB;
  });
}
