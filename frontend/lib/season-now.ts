import { cacheLife } from "next/cache";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { getDataTable, type DataTable } from "@/lib/data-tables";
import { eventPhase, EVENTS_TABLE, readGameEvents } from "@/lib/game-events";

export function seasonRuns(events: DataTable | null, season: string, now: number): boolean {
  const found = readGameEvents(events, DEFAULT_LOCALE).find((event) => event.id === season);
  return found !== undefined && found.end !== null && eventPhase(found, now) === "live";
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
