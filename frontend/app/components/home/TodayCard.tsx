"use client";

import { useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { IconTile, MarkGlyph } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { entityHref } from "@/lib/entity-links";
import { SEASONS, WEATHERS, type Season, type Weather } from "@/types/game-data";
import { useVisitorClock } from "./clock";
import {
  hourLabel,
  isDaytime,
  outNow,
  parseStoredConditions,
  seasonForMonth,
  TODAY_STORAGE_KEY,
  type PlanetConditions,
  type StoredConditions,
  type TodayEntry,
} from "./today";

const CHANGE_EVENT = "mp-today-change";

function storageSnapshot(): string | null {
  try {
    return window.localStorage.getItem(TODAY_STORAGE_KEY);
  } catch {
    return null;
  }
}

function subscribeStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

let memory: string | null = null;

function saveConditions(next: StoredConditions): void {
  const raw = JSON.stringify(next);
  memory = raw;
  try {
    window.localStorage.setItem(TODAY_STORAGE_KEY, raw);
  } catch {
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const readSaved = () => storageSnapshot() ?? memory;
const serverNull = () => null;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const CHIP =
  "inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 border-line bg-chip px-[0.6875rem] text-fine font-extrabold whitespace-nowrap text-ink transition-colors duration-150";

function ChipChoice<T extends string>({
  legend,
  name,
  options,
  value,
  labelFor,
  onChange,
  disabled,
  children,
}: {
  legend: string;
  name: string;
  options: readonly T[];
  value: T | null;
  labelFor: (option: T) => string;
  onChange: (option: T) => void;
  disabled: boolean;
  children?: ReactNode;
}) {
  return (
    <fieldset disabled={disabled} className="mt-2.5 flex min-w-0 flex-wrap items-center gap-1.5">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <label
          key={option}
          className={cn(
            CHIP,
            "cursor-pointer hover:border-line-strong",
            "has-[:checked]:border-action-press has-[:checked]:bg-action has-[:checked]:text-action-ink",
            "has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
            "has-[:disabled]:cursor-wait",
          )}
        >
          <input
            type="radio"
            name={name}
            value={option}
            checked={value === option}
            onChange={() => onChange(option)}
            className="sr-only"
          />
          {labelFor(option)}
        </label>
      ))}
      {children}
    </fieldset>
  );
}

const ROW = 5;

export interface TodayProps {
  entries: TodayEntry[];
}

export default function TodayCard({ entries }: TodayProps) {
  const t = useTranslations();
  const hs = useTranslations("home");
  const uid = useId();
  const today = useVisitorClock();
  const raw = useSyncExternalStore(subscribeStorage, readSaved, serverNull);
  const stored = useMemo(() => parseStoredConditions(raw), [raw]);
  const [expanded, setExpanded] = useState(false);

  const season: Season | null = today ? (stored.season ?? seasonForMonth(today.month)) : null;
  const hour: number | null = today ? (stored.hour ?? today.hour) : null;
  const weather: Weather | null = today ? (stored.weather ?? "clear") : null;
  const conditions = useMemo<PlanetConditions | null>(
    () => (season !== null && hour !== null && weather !== null ? { season, hour, weather } : null),
    [season, hour, weather],
  );
  const out = useMemo(() => (conditions ? outNow(entries, conditions) : []), [entries, conditions]);

  const ready = conditions !== null;
  const update = (patch: Partial<StoredConditions>) => saveConditions({ ...stored, ...patch });
  const collapsible = out.length > ROW;
  const shown = collapsible && !expanded ? out.slice(0, ROW - 1) : out;
  const more = out.length - shown.length;

  return (
    <aside
      aria-labelledby={`${uid}-title`}
      className="on-sheet min-w-0 rounded-[1.5rem] border-4 border-sheet-border bg-sheet p-3.5 shadow-[0_8px_0_var(--edge)] sm:rounded-[1.75rem] sm:border-[5px] sm:p-[1.125rem]"
    >
      <h2 id={`${uid}-title`} className="text-headline leading-tight">
        {hs("todayTitle")}
      </h2>
      <p className="mt-1 text-fine text-muted">{hs("todayLead")}</p>

      <ChipChoice
        legend={hs("season")}
        name="mp-season"
        options={SEASONS}
        value={season}
        labelFor={(option) => t(`season.${option}`)}
        onChange={(option) => update({ season: option })}
        disabled={!ready}
      />
      <ChipChoice
        legend={hs("weather")}
        name="mp-weather"
        options={WEATHERS}
        value={weather}
        labelFor={(option) => t(`weather.${option}`)}
        onChange={(option) => update({ weather: option })}
        disabled={!ready}
      >
        <label
          className={cn(
            CHIP,
            "relative ml-auto cursor-pointer pr-2 hover:border-line-strong has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
          )}
        >
          <MarkGlyph
            name={hour !== null && isDaytime(hour) ? "day" : "night"}
            className="size-4! [stroke-width:2.2]"
          />
          <span className="sr-only">{hs("time")}</span>
          <select
            value={hour ?? ""}
            onChange={(event) => update({ hour: Number(event.target.value) })}
            className="cursor-pointer appearance-none bg-transparent pr-3.5 font-extrabold tabular-nums outline-none"
          >
            {hour === null && <option value="">--:--</option>}
            {HOURS.map((option) => (
              <option key={option} value={option}>
                {hourLabel(option)}
              </option>
            ))}
          </select>
          <svg
            viewBox="0 0 12 12"
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-2 size-2.5 -translate-y-1/2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2.5 4.5 6 8l3.5-3.5" />
          </svg>
        </label>
      </ChipChoice>

      <p className="mt-1.5 flex min-h-6 items-center justify-end gap-2 text-micro text-muted">
        {!ready ? null : stored.hour === null ? (
          hs("clockFollowing")
        ) : (
          <button
            type="button"
            onClick={() => update({ hour: null })}
            className="link inline-flex min-h-6 cursor-pointer items-center gap-1"
          >
            <MarkGlyph name="clock" className="size-3.5!" />
            {hs("useClock")}
          </button>
        )}
      </p>

      <div aria-live="polite" aria-busy={!ready} className="mt-1 min-h-[5.5rem]">
        {!ready ? (
          <p className="text-fine text-muted">{hs("loading")}</p>
        ) : out.length === 0 ? (
          <p className="text-small">{hs("noneAvailable")}</p>
        ) : (
          <>
            <p className="sr-only">{hs("outCount", { count: out.length })}</p>
            <ul className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {shown.map(({ entry, places }) => (
                <li key={entry.art.id} className="min-w-0">
                  <Link
                    href={entityHref(entry)}
                    title={places.join(", ")}
                    className="group/out block rounded-ctl text-center text-micro leading-[1.15] text-ink"
                  >
                    <IconTile entity={entry.art} size="fill" className="mb-1" />
                    <span className="line-clamp-2 break-words group-hover/out:underline">
                      {entry.name}
                    </span>
                  </Link>
                </li>
              ))}
              {collapsible && (
                <li className="min-w-0">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((value) => !value)}
                    className="block w-full cursor-pointer rounded-ctl text-center text-micro leading-[1.15] text-ink"
                  >
                    <span className="mb-1 flex aspect-square w-full items-center justify-center rounded-ctl border-[3px] border-action-press/40 bg-action font-display text-subhead font-extrabold text-action-ink tabular-nums">
                      {expanded ? "−" : `+${more}`}
                    </span>
                    {hs(expanded ? "showFewer" : "seeAll")}
                  </button>
                </li>
              )}
            </ul>
          </>
        )}
      </div>
    </aside>
  );
}
