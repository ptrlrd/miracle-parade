"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useEventText } from "@/app/components/calendar/event-text";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { useServer } from "@/app/components/server/server-store";
import { LeafHeading } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { entityHref } from "@/lib/entity-links";
import { bannerEnd, type Banner } from "@/lib/banners";
import { birthdayMarks, packLabels, type BirthdayEntry } from "@/lib/calendar-timeline";
import { serverTime, type ClockWindow } from "@/lib/event-clock";
import {
  GAME_ZONE,
  shownOnTimeline,
  sortEvents,
  timelineRange,
  weekTicks,
  type GameEvent,
  type GameEventKind,
  type TimelineRange,
} from "@/lib/game-events";

type LegendKind = GameEventKind | "market" | "birthday";

const TONE: Record<LegendKind, string> = {
  event: "bg-tile-green",
  web: "bg-tile-blue",
  creation: "bg-tile-plum",
  banner: "bg-tile-pink",
  season: "bg-tile-yellow",
  market: "bg-tile-coral",
  birthday: "bg-highlight",
};

const OPEN_TONE: Record<GameEventKind, string> = {
  event: "from-tile-green",
  web: "from-tile-blue",
  creation: "from-tile-plum",
  banner: "from-tile-pink",
  season: "from-tile-yellow",
};

const LEGEND: readonly LegendKind[] = ["event", "web", "creation", "banner", "season", "market", "birthday"];

const TODAY_GAP = 7;
const EDGE_TICK = 96;
const TODAY_FROM_LEFT = 0.25;
const BIRTHDAY_ROWS = 4;
const NARROWEST_PLOT_PX = 640;
const LABEL_CHAR_PX = 6.6;
const LABEL_EXTRA_PX = 22;

interface TimedWindow {
  key: string;
  title: string;
  detail?: string;
  start: number;
  end: number;
}

function percent(at: number, range: TimelineRange): number {
  return Math.min(100, Math.max(0, ((at - range.from) / (range.to - range.from)) * 100));
}

function timedWindows(
  windows: readonly ClockWindow[],
  kind: ClockWindow["kind"],
  server: ReturnType<typeof useServer>,
): TimedWindow[] {
  return windows
    .filter((window) => window.kind === kind)
    .flatMap((window) => {
      const start = serverTime(window.start, server);
      const end = serverTime(window.end, server);
      return Number.isFinite(start) && Number.isFinite(end)
        ? [{ key: window.key, title: window.title, detail: window.detail, start, end }]
        : [];
    });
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

function seasonSpans(seasons: readonly TimedWindow[]): GameEvent[] {
  return seasons.map((season) => ({
    id: `season:${season.key}`,
    kind: "season" as const,
    name: season.title,
    start: season.start,
    end: season.end,
    untilClaimed: false,
    rewards: "",
    href: null,
    stages: [],
  }));
}

function Bar({ event, range }: { event: GameEvent; range: TimelineRange }) {
  const start = percent(event.start ?? range.from, range);
  const openEnd = event.end === null;
  const end = percent(event.end ?? range.to, range);
  return (
    <>
      <span
        className={`absolute inset-y-1 rounded-ctl border-2 border-line-strong ${
          openEnd ? `bg-linear-to-r ${OPEN_TONE[event.kind]} to-transparent` : TONE[event.kind]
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
            className={`absolute inset-y-2 rounded-ctl border-2 border-line-strong opacity-80 ${TONE[event.kind]}`}
            style={{ left: `${from}%`, width: `${Math.max(to - from, 0.8)}%` }}
          />
        );
      })}
    </>
  );
}

function Lane({
  label,
  title,
  className = "h-8",
  children,
}: {
  label: string;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-2 py-0.5">
      <span
        className="sticky left-0 z-edge -ml-3 w-27 flex-none self-stretch truncate bg-raise py-1 pl-3 text-fine leading-6 font-bold sm:static sm:ml-0 sm:w-50 sm:bg-transparent sm:pl-0"
        title={label}
      >
        {label}
      </span>
      <span className={`relative flex-1 ${className}`} title={title}>
        {children}
      </span>
    </li>
  );
}

export function CalendarTimeline({
  events,
  banners,
  windows,
  birthdays,
  lang,
}: {
  events: GameEvent[];
  banners: Banner[];
  windows: ClockWindow[];
  birthdays: BirthdayEntry[];
  lang: string;
}) {
  const t = useTranslations("events");
  const tc = useTranslations("calendar");
  const server = useServer();
  const minute = useMinute();
  const now = (minute ?? 0) * 60_000;
  const { gameRange, when } = useEventText(lang, now);
  const scroller = useRef<HTMLDivElement>(null);
  const todayMark = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  useEffect(() => {
    const box = scroller.current;
    const mark = todayMark.current;
    if (placed.current || !box || !mark || box.scrollWidth <= box.clientWidth) return;
    placed.current = true;
    const edge = box.getBoundingClientRect().left - box.scrollLeft;
    const offset = mark.getBoundingClientRect().left - edge;
    const labels = (mark.parentElement?.getBoundingClientRect().left ?? edge) - edge;
    box.scrollLeft = Math.max(0, offset - labels - (box.clientWidth - labels) * TODAY_FROM_LEFT);
  }, [minute]);

  const heading = (
    <>
      <LeafHeading id="timeline-title" title={t("timelineTitle")} tone="action" variant="article" />
      <p className="mb-3 max-w-measure text-fine text-muted">
        {t("timelineAbout")} <span className="sm:hidden">{t("scrollHint")}</span>
      </p>
    </>
  );
  if (minute === null)
    return (
      <>
        {heading}
        <p className="min-h-72 text-fine text-muted">{t("loading")}</p>
      </>
    );

  const seasons = timedWindows(windows, "season", server);
  const market = timedWindows(windows, "market", server);
  const seasonBars = seasonSpans(seasons);
  const bannerBars = bannerEvents(banners, server);
  const range = timelineRange([...events, ...seasonBars, ...bannerBars], now);
  const inRange = (item: { start: number; end: number }) => item.start < range.to && item.end > range.from;
  const eventRows = sortEvents(events, now).filter((event) => shownOnTimeline(event, range));
  const bannerRows = sortEvents(bannerBars, now).filter((event) => shownOnTimeline(event, range));
  const shownSeasons = seasons.filter(inRange);
  const shownMarket = market.filter(inRange);
  const currentSeason = seasons.find((season) => season.start <= now && now < season.end);
  const marks = birthdayMarks(birthdays, range);
  const labelRows = packLabels(
    marks.map((mark) => ({
      start: percent(mark.at, range),
      width: ((mark.name.length * LABEL_CHAR_PX + LABEL_EXTRA_PX) / NARROWEST_PLOT_PX) * 100,
    })),
    BIRTHDAY_ROWS,
  );
  const usedRows = Math.max(1, ...labelRows.map((row) => row + 1));
  const ticks = weekTicks(range);
  const day = new Intl.DateTimeFormat(lang, { month: "short", day: "numeric" });
  const birthdayDay = new Intl.DateTimeFormat(lang, { month: "long", day: "numeric", timeZone: GAME_ZONE });
  const todayAt = percent(now, range);
  const hiddenTick = (tick: number) =>
    Math.abs(percent(tick, range) - todayAt) < TODAY_GAP || percent(tick, range) > EDGE_TICK;

  return (
    <>
      {heading}
      <div ref={scroller} className="overflow-x-auto rounded-ctl border border-line-strong bg-raise">
        <div className="relative min-w-[56rem] overflow-x-clip px-3 pt-2 pb-3">
          <div className="flex h-6">
            <span
              aria-hidden
              className="sticky left-0 z-edge -ml-3 w-29 flex-none bg-raise sm:static sm:ml-0 sm:w-52 sm:bg-transparent"
            />
            <div className="relative flex-1 text-fine text-muted">
              {ticks.map((tick) => (
                <span
                  key={tick}
                  aria-hidden={hiddenTick(tick)}
                  className={`absolute top-0 -translate-x-1/2 whitespace-nowrap tabular-nums ${
                    hiddenTick(tick) ? "invisible" : ""
                  }`}
                  style={{ left: `${percent(tick, range)}%` }}
                >
                  {day.format(new Date(tick))}
                </span>
              ))}
            </div>
          </div>
          <ul className="relative">
            <li aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-26 sm:left-52">
              {currentSeason && (
                <span
                  className="absolute inset-y-0 bg-tile-yellow/15"
                  style={{
                    left: `${percent(currentSeason.start, range)}%`,
                    width: `${percent(currentSeason.end, range) - percent(currentSeason.start, range)}%`,
                  }}
                />
              )}
              {ticks.map((tick) => (
                <span
                  key={tick}
                  className="absolute inset-y-0 border-l border-line"
                  style={{ left: `${percent(tick, range)}%` }}
                />
              ))}
              <span
                ref={todayMark}
                className="absolute inset-y-0 z-lift border-l-2 border-action-press"
                style={{ left: `${todayAt}%` }}
              >
                <span className="absolute -top-6 -translate-x-1/2 rounded-ctl bg-action px-2 text-fine font-extrabold text-action-ink">
                  {t("today")}
                </span>
              </span>
            </li>
            {shownSeasons.length > 0 && (
              <Lane label={tc("seasons")}>
                {shownSeasons.map((season) => {
                  const from = percent(season.start, range);
                  const to = percent(season.end, range);
                  return (
                    <span
                      key={season.key}
                      title={`${season.title}: ${gameRange(season.start, season.end)}`}
                      className={`absolute inset-y-1 flex items-center rounded-ctl border-2 border-line-strong px-2 text-fine font-extrabold text-ink ${TONE.season} ${
                        season.start < range.from ? "rounded-l-none border-l-0" : ""
                      } ${season.end > range.to ? "rounded-r-none border-r-0" : ""}`}
                      style={{ left: `${from}%`, width: `${Math.max(to - from, 0.8)}%` }}
                    >
                      <span className="sticky left-28 whitespace-nowrap sm:left-0">{to - from > 6 ? season.title : ""}</span>
                    </span>
                  );
                })}
              </Lane>
            )}
            {eventRows.map((event) => (
              <Lane key={event.id} label={event.name} title={when(event)}>
                <Bar event={event} range={range} />
              </Lane>
            ))}
            {bannerRows.map((event) => (
              <Lane key={event.id} label={event.name} title={when(event)}>
                <Bar event={event} range={range} />
              </Lane>
            ))}
            {shownMarket.length > 0 && (
              <Lane label={tc("market")}>
                {shownMarket.map((window) => {
                  const from = percent(window.start, range);
                  const to = percent(window.end, range);
                  return (
                    <span
                      key={window.key}
                      title={`${gameRange(window.start, window.end)}${window.detail ? `: ${window.detail}` : ""}`}
                      className={`absolute inset-y-1.5 rounded-ctl border-2 border-line-strong ${TONE.market}`}
                      style={{ left: `calc(${from}% + 1px)`, width: `calc(${Math.max(to - from, 0.8)}% - 2px)` }}
                    />
                  );
                })}
              </Lane>
            )}
            {marks.length > 0 && (
              <Lane label={tc("birthdays")} className="my-1">
                <span className="block [--row:1.75rem] max-sm:[--row:2.75rem]" style={{ height: `calc(var(--row) * ${usedRows})` }} />
                {marks.map((mark, index) => {
                  const row = labelRows[index];
                  const title = `${mark.name}: ${birthdayDay.format(new Date(mark.at))}`;
                  return (
                    <Link
                      key={mark.key}
                      href={entityHref({ kind: "neighbor", slug: mark.slug })}
                      title={title}
                      aria-label={title}
                      className="group absolute flex min-h-7 -translate-x-1.5 [--row:1.75rem] max-sm:min-h-11 max-sm:[--row:2.75rem] items-center gap-1 rounded-ctl text-fine leading-none font-bold whitespace-nowrap text-ink hover:underline"
                      style={{ left: `${percent(mark.at, range)}%`, top: `calc(var(--row) * ${Math.max(row, 0)})` }}
                    >
                      <span
                        aria-hidden
                        className={`size-3 flex-none rounded-ctl border-2 border-line-strong ${TONE.birthday}`}
                      />
                      {row >= 0 && <span aria-hidden>{mark.name}</span>}
                    </Link>
                  );
                })}
              </Lane>
            )}
          </ul>
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-fine text-muted">
        {LEGEND.map((kind) => (
          <li key={kind} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={`inline-block size-3 rounded-ctl border-2 border-line-strong ${TONE[kind]}`} />
            {t(`kind.${kind}`)}
          </li>
        ))}
      </ul>
    </>
  );
}
