import { cacheLife } from "next/cache";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { getDataTable, type DataTable } from "@/lib/data-tables";
import { eventPhase, EVENTS_TABLE, readGameEvents } from "@/lib/game-events";
import type { SeasonEnd } from "@/types/game-data";

export interface SeasonEnding {
  at: number;
  over: boolean;
}

export function seasonRuns(events: DataTable | null, season: string, now: number): boolean {
  const found = readGameEvents(events, DEFAULT_LOCALE).find((event) => event.id === season);
  return found !== undefined && found.end !== null && eventPhase(found, now) === "live";
}

const words = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

export function seasonEnding(
  events: DataTable | null,
  notices: Pick<SeasonEnd, "warning" | "message">,
  now: number,
): SeasonEnding | null {
  const said = [notices.warning, notices.message].map((notice) => words(notice[DEFAULT_LOCALE] ?? ""));
  const season = readGameEvents(events, DEFAULT_LOCALE).find(({ id }) => said.some((notice) => notice.includes(words(id))));
  return season && season.end !== null ? { at: season.end, over: season.end < now } : null;
}

async function cachedNow(): Promise<number> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  return Date.now();
}

export async function seasonRunsNow(season: string): Promise<boolean> {
  const events = await getDataTable(EVENTS_TABLE).catch(() => null);
  return events !== null && seasonRuns(events, season, await cachedNow());
}

export async function seasonEndingNow(notices: SeasonEnd): Promise<SeasonEnding | null> {
  const events = await getDataTable(EVENTS_TABLE).catch(() => null);
  return events && seasonEnding(events, notices, await cachedNow());
}
