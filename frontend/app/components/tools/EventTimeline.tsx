"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { ArrowUpRight } from "lucide-react";
import { useServer } from "@/app/components/server/server-store";
import { Tag } from "@/app/components/ui";
import { bannerEnd, type Banner } from "@/lib/banners";
import { serverTime, timeLeft, type ClockWindow } from "@/lib/event-clock";
import {
  eventPhase,
  lastMoment,
  shownOnTimeline,
  sortEvents,
  timelineRange,
  weekTicks,
  type GameEvent,
  type GameEventKind,
  type GameEventPhase,
  type TimelineRange,
} from "@/lib/game-events";

const BAR_TONE: Record<GameEventKind, string> = {
  event: "bg-tile-green",
  web: "bg-tile-blue",
  creation: "bg-tile-plum",
  banner: "bg-tile-pink",
  season: "bg-tile-yellow",
};

const GAME_ZONE = "Asia/Singapore";
const TODAY_GAP = 4;

const OPEN_TONE: Record<GameEventKind, string> = {
  event: "from-tile-green",
  web: "from-tile-blue",
  creation: "from-tile-plum",
  banner: "from-tile-pink",
  season: "from-tile-yellow",
};

function subscribeMinute(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 30_000);
  return () => window.clearInterval(timer);
}

const currentMinute = () => Math.floor(Date.now() / 60_000);
const serverNull = () => null;

function percent(at: number, range: TimelineRange): number {
  return Math.min(100, Math.max(0, ((at - range.from) / (range.to - range.from)) * 100));
}

function bannerEvents(banners: readonly Banner[], server: ReturnType<typeof useServer>): GameEvent[] {
  return banners.flatMap((banner) => {
    const end = bannerEnd(banner, server);
    return Number.isFinite(end)
      ? [
          {
            id: `banner:${banner.name}`,
            kind: "banner" as const,
            name: banner.name,
            start: null,
            end,
            untilClaimed: false,
            rewards: banner.contents,
            href: null,
            stages: [],
          },
        ]
      : [];
  });
}

function seasonEvents(windows: readonly ClockWindow[], server: ReturnType<typeof useServer>): GameEvent[] {
  return windows
    .filter((window) => window.kind === "season")
    .flatMap((window) => {
      const start = serverTime(window.start, server);
      const end = serverTime(window.end, server);
      return Number.isFinite(start) && Number.isFinite(end)
        ? [
            {
              id: `season:${window.key}`,
              kind: "season" as const,
              name: window.title,
              start,
              end,
              untilClaimed: false,
              rewards: "",
              href: null,
              stages: [],
            },
          ]
        : [];
    });
}

function Bar({ event, range }: { event: GameEvent; range: TimelineRange }) {
  const start = percent(event.start ?? range.from, range);
  const openEnd = event.end === null;
  const end = percent(event.end ?? range.to, range);
  return (
    <>
      <span
        className={`absolute inset-y-1 rounded-full border-2 border-line-strong ${
          openEnd ? `bg-linear-to-r ${OPEN_TONE[event.kind]} to-transparent` : BAR_TONE[event.kind]
        } ${event.start === null || event.start < range.from ? "rounded-l-none border-l-0" : ""}`}
        style={{ left: `${start}%`, width: `${Math.max(end - start, 0.8)}%` }}
      />
      {event.stages.map((stage) => {
        const from = percent(stage.start, range);
        const to = percent(stage.end, range);
        return (
          <span
            key={stage.name}
            title={stage.name}
            className={`absolute inset-y-2 rounded-full border-2 border-dashed border-line-strong opacity-80 ${BAR_TONE[event.kind]}`}
            style={{ left: `${from}%`, width: `${Math.max(to - from, 0.8)}%` }}
          />
        );
      })}
    </>
  );
}

export function EventTimeline({
  events,
  banners,
  windows,
  lang,
}: {
  events: GameEvent[];
  banners: Banner[];
  windows: ClockWindow[];
  lang: string;
}) {
  const t = useTranslations("events");
  const format = useSiteFormatter();
  const server = useServer();
  const minute = useSyncExternalStore(subscribeMinute, currentMinute, serverNull);
  if (minute === null) return <p className="min-h-40 text-fine text-muted">{t("loading")}</p>;

  const now = minute * 60_000;
  const all = [...events, ...seasonEvents(windows, server), ...bannerEvents(banners, server)];
  const range = timelineRange(all, now);
  const rows = sortEvents(all, now).filter((event) => shownOnTimeline(event, range));
  const ticks = weekTicks(range);
  const day = new Intl.DateTimeFormat(lang, { month: "short", day: "numeric" });
  const gameDay = new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", timeZone: GAME_ZONE });
  const gameRange = (from: number, to: number) =>
    format.dateTimeRange(new Date(from), new Date(to), { month: "short", day: "numeric", timeZone: GAME_ZONE });
  const todayAt = percent(now, range);
  const listed = sortEvents(events, now);
  const left = (ms: number) => {
    const parts = timeLeft(ms);
    if (parts.days > 0) return t("leftDays", parts);
    if (parts.hours > 0) return t("leftHours", parts);
    return parts.minutes > 0 ? t("leftMinutes", parts) : t("leftNow");
  };
  const when = (event: GameEvent) => {
    const last = lastMoment(event);
    if (event.start !== null && event.end !== null)
      return gameRange(event.start, event.end);
    if (event.start !== null) return t("fromDate", { date: gameDay.format(new Date(event.start)) });
    return last !== null ? t("untilDate", { date: gameDay.format(new Date(last)) }) : "";
  };
  const status = (event: GameEvent, phase: GameEventPhase) => {
    if (phase === "upcoming" && event.start !== null) return t("startsIn", { left: left(event.start - now) });
    if (phase === "ended") return t("ended");
    if (event.end !== null && event.end > now) return t("endsIn", { left: left(event.end - now) });
    if (event.untilClaimed) return t("untilClaimed");
    const stage = event.stages.find((each) => each.end > now);
    return stage ? t("stageNow", { stage: stage.name, left: left((stage.start > now ? stage.start : stage.end) - now) }) : "";
  };

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="timeline-title">
        <h2 id="timeline-title" className="mb-1 text-subhead">
          {t("timelineTitle")}
        </h2>
        <p className="mb-3 max-w-measure text-fine text-muted">{t("timelineNote")}</p>
        <div className="overflow-x-auto rounded-2xl border-2 border-line bg-raise">
          <div className="relative min-w-[56rem] px-3 pt-2 pb-3">
            <div className="relative ml-38 h-6 text-fine text-muted sm:ml-52">
              {ticks.map((tick) => (
                <span
                  key={tick}
                  aria-hidden={Math.abs(percent(tick, range) - todayAt) < TODAY_GAP}
                  className={`absolute top-0 -translate-x-1/2 whitespace-nowrap tabular-nums ${
                    Math.abs(percent(tick, range) - todayAt) < TODAY_GAP ? "invisible" : ""
                  }`}
                  style={{ left: `${percent(tick, range)}%` }}
                >
                  {day.format(new Date(tick))}
                </span>
              ))}
            </div>
            <ul className="relative">
              <li aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-38 sm:left-52">
                {ticks.map((tick) => (
                  <span
                    key={tick}
                    className="absolute inset-y-0 border-l border-dotted border-line"
                    style={{ left: `${percent(tick, range)}%` }}
                  />
                ))}
                <span
                  className="absolute inset-y-0 z-10 border-l-2 border-action-press"
                  style={{ left: `${todayAt}%` }}
                >
                  <span className="absolute -top-6 -translate-x-1/2 rounded-full bg-action px-2 text-fine font-extrabold text-action-ink">
                    {t("today")}
                  </span>
                </span>
              </li>
              {rows.map((event) => (
                <li key={event.id} className="flex items-center gap-2 py-0.5">
                  <span className="w-36 flex-none truncate text-fine font-bold sm:w-50" title={event.name}>
                    {event.name}
                  </span>
                  <span className="relative h-8 flex-1" title={when(event)}>
                    <Bar event={event} range={range} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-fine text-muted">
          {(["event", "web", "creation", "season", "banner"] as const).map((kind) => (
            <li key={kind} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`inline-block size-3 rounded-full border-2 border-line-strong ${BAR_TONE[kind]}`} />
              {t(`kind.${kind}`)}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="events-list">
        <h2 id="events-list" className="mb-1 text-subhead">
          {t("eventsTitle")}
        </h2>
        <p className="mb-3 max-w-measure text-fine text-muted">{t("eventsNote")}</p>
        <ul className="grid gap-2.5 md:grid-cols-2">
          {listed.map((event) => {
            const phase = eventPhase(event, now);
            return (
              <li key={event.id} className={`panel flex flex-col gap-1.5 ${phase === "ended" ? "opacity-75" : ""}`}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag>{t(`phaseTag.${phase}`)}</Tag>
                  <Tag>{t(`kind.${event.kind}`)}</Tag>
                </div>
                <p className="font-display text-lead leading-tight font-extrabold break-words">{event.name}</p>
                <p className="text-fine text-muted">{when(event)}</p>
                {phase !== "ended" && <p className="text-small font-extrabold">{status(event, phase)}</p>}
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
                    className="link mt-auto inline-flex items-center gap-1 text-fine font-bold"
                  >
                    {t("officialNotice")}
                    <ArrowUpRight aria-hidden className="size-3.5" strokeWidth={2.6} />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
