"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { MarkGlyph, Segmented } from "@/app/components/ui";
import { useServerClock } from "@/app/components/server/server-clock";
import { ServerTime } from "@/app/components/server/ServerTime";
import { cn } from "@/lib/cn";
import { SEASONS, WEATHERS, type Season, type Weather } from "@/types/game-data";
import {
  hourLabel,
  isDaytime,
  parseStoredConditions,
  seasonForMonth,
  TODAY_STORAGE_KEY,
  type PlanetConditions,
  type StoredConditions,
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
  "inline-flex min-h-10 items-center gap-1.5 rounded-ctl border-2 border-line bg-chip px-[0.6875rem] text-fine font-extrabold whitespace-nowrap text-ink transition-colors duration-150";

export interface ConditionState {
  season: Season | null;
  hour: number | null;
  weather: Weather | null;
  conditions: PlanetConditions | null;
  followsClock: boolean;
  update: (patch: Partial<StoredConditions>) => void;
}

export function usePlanetConditions(): ConditionState {
  const today = useServerClock();
  const raw = useSyncExternalStore(subscribeStorage, readSaved, serverNull);
  const stored = useMemo(() => parseStoredConditions(raw), [raw]);
  const season: Season | null = today ? (stored.season ?? seasonForMonth(today.month)) : null;
  const hour: number | null = today ? (stored.hour ?? today.hour) : null;
  const weather: Weather | null = today ? (stored.weather ?? "clear") : null;
  const conditions = useMemo<PlanetConditions | null>(
    () => (season !== null && hour !== null && weather !== null ? { season, hour, weather } : null),
    [season, hour, weather],
  );
  return {
    season,
    hour,
    weather,
    conditions,
    followsClock: stored.hour === null,
    update: (patch) => saveConditions({ ...stored, ...patch }),
  };
}

export function ConditionControls({ state }: { state: ConditionState }) {
  const t = useTranslations();
  const hs = useTranslations("home");
  const { season, hour, weather, update } = state;
  const ready = state.conditions !== null;
  return (
    <>
      <Segmented
        legend={hs("season")}
        name="mp-season"
        value={season ?? ""}
        onChange={(option) => {
          const picked = SEASONS.find((each) => each === option);
          if (picked) update({ season: picked });
        }}
        disabled={!ready}
        options={SEASONS.map((option) => ({ value: option, label: t(`season.${option}`) }))}
        className="mt-2.5 [&>label]:px-1.5"
      />
      <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
        <Segmented
          legend={hs("weather")}
          name="mp-weather"
          value={weather ?? ""}
          onChange={(option) => {
            const picked = WEATHERS.find((each) => each === option);
            if (picked) update({ weather: picked });
          }}
          disabled={!ready}
          options={WEATHERS.map((option) => ({ value: option, label: t(`weather.${option}`) }))}
          className="flex-1 [&>label]:px-1.5"
        />
        <label
          className={cn(
            CHIP,
            "relative min-h-[3.25rem] flex-none cursor-pointer pr-2 hover:border-line-strong has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
          )}
        >
          <MarkGlyph
            name={hour !== null && isDaytime(hour) ? "day" : "night"}
            className="size-4! [stroke-width:2.2]"
          />
          <span className="sr-only">{hs("time")}</span>
          <select
            value={hour ?? ""}
            disabled={!ready}
            onChange={(event) => update({ hour: Number(event.target.value) })}
            className="cursor-pointer -my-3 appearance-none bg-transparent py-3 pr-3.5 font-extrabold tabular-nums outline-none"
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
      </div>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <ServerTime />
        {ready && !state.followsClock && (
          <button
            type="button"
            onClick={() => update({ hour: null })}
            className="link inline-flex min-h-6 cursor-pointer items-center gap-1 text-fine"
          >
            <MarkGlyph name="clock" className="size-3.5!" />
            {hs("useServerClock")}
          </button>
        )}
      </div>
    </>
  );
}
