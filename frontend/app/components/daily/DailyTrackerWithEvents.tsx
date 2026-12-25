import { getLocale } from "next-intl/server";
import { unstable_rethrow } from "next/navigation";
import type { Locale } from "@/i18n/locales";
import { EVENTS_WITH_DAILY_TASKS } from "@/lib/daily-tasks";
import { getDataTable } from "@/lib/data-tables";
import { EVENTS_TABLE, readGameEvents, type GameEvent } from "@/lib/game-events";
import { today } from "@/lib/today";
import { DailyTracker } from "./DailyTracker";

async function eventsWithDailyTasks(locale: Locale): Promise<GameEvent[]> {
  const listed: ReadonlySet<string> = new Set(EVENTS_WITH_DAILY_TASKS.map(({ id }) => id));
  try {
    return readGameEvents(await getDataTable(EVENTS_TABLE), locale).filter(({ id }) => listed.has(id));
  } catch (error) {
    unstable_rethrow(error);
    return [];
  }
}

export async function DailyTrackerWithEvents() {
  const [events, date] = await Promise.all([eventsWithDailyTasks((await getLocale()) as Locale), today()]);
  return <DailyTracker events={events} serverNow={Date.parse(`${date}T12:00:00Z`)} />;
}
