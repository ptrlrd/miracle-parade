"use client";

import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { timeLeft } from "@/lib/event-clock";
import { lastMoment, type GameEvent, type GameEventPhase } from "@/lib/game-events";

export const GAME_ZONE = "Asia/Singapore";

export function useEventText(lang: string, now: number) {
  const t = useTranslations("events");
  const format = useSiteFormatter();
  const gameDay = new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", timeZone: GAME_ZONE });
  const gameRange = (from: number, to: number) =>
    format.dateTimeRange(new Date(from), new Date(to), { month: "short", day: "numeric", timeZone: GAME_ZONE });
  const left = (ms: number) => {
    const parts = timeLeft(ms);
    if (parts.days > 0) return t("leftDays", parts);
    if (parts.hours > 0) return t("leftHours", parts);
    return parts.minutes > 0 ? t("leftMinutes", parts) : t("leftNow");
  };
  const when = (event: GameEvent) => {
    const last = lastMoment(event);
    if (event.start !== null && event.end !== null) return gameRange(event.start, event.end);
    if (event.start !== null) return t("fromDate", { date: gameDay.format(new Date(event.start)) });
    return last !== null ? t("untilDate", { date: gameDay.format(new Date(last)) }) : "";
  };
  const status = (event: GameEvent, phase: GameEventPhase) => {
    if (phase === "upcoming" && event.start !== null) return t("startsIn", { left: left(event.start - now) });
    if (phase === "ended") return t("ended");
    if (event.end !== null && event.end > now) return t("endsIn", { left: left(event.end - now) });
    if (event.untilClaimed) return t("untilClaimed");
    const stage = event.stages.find((each) => each.end > now);
    return stage
      ? t("stageNow", { stage: stage.name, left: left((stage.start > now ? stage.start : stage.end) - now) })
      : "";
  };
  return { gameRange, when, status };
}
