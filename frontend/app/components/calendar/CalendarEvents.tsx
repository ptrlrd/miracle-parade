"use client";

import { useTranslations } from "next-intl";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { useEventText } from "@/app/components/calendar/event-text";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { LeafHeading, Tag } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { eventPhase, sortEvents, type GameEvent } from "@/lib/game-events";
import { SEASON_GUIDE_HOME } from "@/lib/retired-tables";

const SEASON_EVENT = /snowfall/;

export function CalendarEvents({
  events,
  lang,
  serverNow,
}: {
  events: GameEvent[];
  lang: string;
  serverNow: number;
}) {
  const t = useTranslations("events");
  const minute = useMinute();
  const live = minute !== null;
  const now = live ? minute * 60_000 : serverNow;
  const { gameRange, when, status } = useEventText(lang, now);

  const sorted = sortEvents(events, now);
  const listed = sorted.filter((event) => eventPhase(event, now) !== "ended");
  const ended = sorted.filter((event) => eventPhase(event, now) === "ended");

  const row = (event: GameEvent) => {
    const phase = eventPhase(event, now);
    const standing = live ? status(event, phase) : event.untilClaimed ? t("untilClaimed") : "";
    return (
      <li
        key={event.id}
        className="grid gap-x-5 gap-y-1.5 px-3.5 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] sm:px-4"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-display text-lead leading-tight font-extrabold break-words">{event.name}</p>
          <p className="flex flex-wrap items-center gap-1.5 text-fine text-muted">
            <Tag className={phase === "live" ? "bg-tag-positive text-tag-positive-ink" : undefined}>
              {t(`phaseTag.${phase}`)}
            </Tag>
            <span>{t(`kind.${event.kind}`)}</span>
            <span aria-hidden>·</span>
            <span suppressHydrationWarning>{when(event)}</span>
          </p>
          {standing && <p className="text-small font-extrabold">{standing}</p>}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          {event.stages.length > 0 && (
            <ul className="text-fine text-muted">
              {event.stages.map((stage) => (
                <li key={stage.name} suppressHydrationWarning>
                  {stage.name}: {gameRange(stage.start, stage.end)}
                </li>
              ))}
            </ul>
          )}
          {event.rewards && <p className="text-small break-words">{event.rewards}</p>}
          {SEASON_EVENT.test(event.id) && (
            <Link href={SEASON_GUIDE_HOME} className="link tap self-start text-fine font-bold">
              {t("seasonGuide")}
            </Link>
          )}
          {event.href && (
            <a
              href={event.href}
              target="_blank"
              rel="noopener"
              className="link inline-flex min-h-11 items-center gap-1 self-start text-fine font-bold sm:min-h-0"
            >
              {t("officialNotice")}
              <ArrowUpRight aria-hidden className="size-3.5" strokeWidth={2.6} />
            </a>
          )}
        </div>
      </li>
    );
  };

  const frame = "flex flex-col divide-y divide-line rounded-ctl border border-line-strong bg-paper";

  return (
    <>
      <LeafHeading id="events-list" title={t("eventsTitle")} tone="action" variant="article" />
      <p className="mb-3 max-w-measure text-fine text-muted">{t("eventsNote")}</p>
      <ul className={frame}>{listed.map(row)}</ul>
      {ended.length > 0 && (
        <details className="group mt-4">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-ctl border-2 border-line bg-chip px-4 font-display text-small font-extrabold text-ink hover:border-line-strong [&::-webkit-details-marker]:hidden">
            <ChevronDown
              aria-hidden
              className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
              strokeWidth={2.6}
            />
            {t("endedEvents", { count: ended.length })}
          </summary>
          <ul className={`${frame} mt-3`}>{ended.map(row)}</ul>
        </details>
      )}
    </>
  );
}
