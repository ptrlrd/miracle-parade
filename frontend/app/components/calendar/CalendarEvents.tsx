"use client";

import { useTranslations } from "next-intl";
import { ArrowUpRight } from "lucide-react";
import { useEventText } from "@/app/components/calendar/event-text";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { LeafHeading, Tag } from "@/app/components/ui";
import { eventPhase, sortEvents, type GameEvent } from "@/lib/game-events";

export function CalendarEvents({ events, lang }: { events: GameEvent[]; lang: string }) {
  const t = useTranslations("events");
  const minute = useMinute();
  const now = (minute ?? 0) * 60_000;
  const { gameRange, when, status } = useEventText(lang, now);

  const heading = (
    <>
      <LeafHeading id="events-list" title={t("eventsTitle")} tone="action" variant="article" />
      <p className="mb-3 max-w-measure text-fine text-muted">{t("eventsNote")}</p>
    </>
  );
  if (minute === null)
    return (
      <>
        {heading}
        <p className="min-h-40 text-fine text-muted">{t("loading")}</p>
      </>
    );

  const sorted = sortEvents(events, now);
  const listed = sorted.filter((event) => eventPhase(event, now) !== "ended");
  const ended = sorted.filter((event) => eventPhase(event, now) === "ended");

  return (
    <>
      {heading}
      <ul className="flex flex-col divide-y-2 divide-dotted divide-line rounded-ctl border-2 border-line bg-paper">
        {listed.map((event) => {
          const phase = eventPhase(event, now);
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
                  <span>{when(event)}</span>
                </p>
                <p className="text-small font-extrabold">{status(event, phase)}</p>
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                {event.stages.length > 0 && (
                  <ul className="text-fine text-muted">
                    {event.stages.map((stage) => (
                      <li key={stage.name}>
                        {stage.name}: {gameRange(stage.start, stage.end)}
                      </li>
                    ))}
                  </ul>
                )}
                {event.rewards && <p className="text-small break-words">{event.rewards}</p>}
                {event.href && (
                  <a
                    href={event.href}
                    target="_blank"
                    rel="noopener"
                    className="link inline-flex items-center gap-1 self-start text-fine font-bold"
                  >
                    {t("officialNotice")}
                    <ArrowUpRight aria-hidden className="size-3.5" strokeWidth={2.6} />
                  </a>
                )}
              </div>
            </li>
          );
        })}
        {ended.length > 0 && (
          <li className="px-3.5 py-2.5 text-fine text-muted sm:px-4">
            <span className="font-extrabold">{t("endedList")}</span> {ended.map((event) => event.name).join(" · ")}
          </li>
        )}
      </ul>
    </>
  );
}
