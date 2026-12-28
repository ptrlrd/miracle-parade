import { HTML_LANG, type Locale } from "@/i18n/locales";
import { seasonForMonth } from "@/app/components/home/today";
import { SEASONS, type Season } from "@/types/game-data";

export const MONTHS_IN_YEAR = 12;

const months = Array.from({ length: MONTHS_IN_YEAR }, (_, at) => at + 1);
const after = (month: number, steps = 1) => ((month - 1 + steps) % MONTHS_IN_YEAR) + 1;

export function monthsInSeason(seasons: readonly Season[]): boolean[] {
  return months.map((month) => seasons.includes(seasonForMonth(month)));
}

export function seasonSpans(seasons: readonly Season[]): { season: Season; first: number; last: number }[] {
  return SEASONS.filter((season) => seasons.includes(season)).map((season) => {
    const first = months.find((month) => seasonForMonth(month) === season && seasonForMonth(after(month, 11)) !== season)!;
    return { season, first, last: after(first, 2) };
  });
}

export interface SeasonTurn {
  out: boolean;
  month: number;
  day: number;
}

export function seasonTurn(seasons: readonly Season[], today: { year: number; month: number }): SeasonTurn {
  const out = seasons.includes(seasonForMonth(today.month));
  const changes = months.find(
    (steps) => seasons.includes(seasonForMonth(after(today.month, steps))) !== out,
  );
  const turn = after(today.month, changes ?? MONTHS_IN_YEAR);
  if (!out) return { out, month: turn, day: 1 };
  const last = after(turn, MONTHS_IN_YEAR - 1);
  const year = last < today.month ? today.year + 1 : today.year;
  return { out, month: last, day: new Date(Date.UTC(year, last, 0)).getUTCDate() };
}

const LEAP_YEAR = 2024;

export function monthDay(locale: Locale, options: Intl.DateTimeFormatOptions, month: number, day = 1): string {
  return new Intl.DateTimeFormat(HTML_LANG[locale], { ...options, timeZone: "UTC" }).format(
    new Date(Date.UTC(LEAP_YEAR, month - 1, day)),
  );
}

export function winterRun(seasons: readonly Season[]): { seasons: Season[]; first: number; last: number } | null {
  const spans = seasonSpans(seasons);
  if (spans.length < 2 || spans.length === SEASONS.length) return null;
  const starts = spans.filter((span) => !spans.some((other) => after(other.last) === span.first));
  if (starts.length !== 1) return null;
  const run = [starts[0]];
  while (run.length < spans.length) run.push(spans.find((span) => span.first === after(run[run.length - 1].last))!);
  const last = run[run.length - 1].last;
  return last < run[0].first ? { seasons: run.map((span) => span.season), first: run[0].first, last } : null;
}
