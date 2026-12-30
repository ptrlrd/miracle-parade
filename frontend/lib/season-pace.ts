import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataSection, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export const SEASON_PACE_TABLE = "season-of-snowfall";
export const SEASON_PACE_KEY = "mp-season-snowfall";
export const SEASON_PACE_ANCHOR = "season-pace";
export const FOOTPRINTS_TASK = "footprints";
export const PASS_DAILY_BONUS = 1;
export const MOST_HELD = 999;
export const MOST_A_DAY = 99;

const KEEPSAKES_SECTION = "neighbor-keepsakes";
const FOOTPRINTS_SECTION = "footprints";
const FREE_TRACK = "free";
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export interface KeepsakeTrack {
  id: string;
  name: string;
  free: number[];
  pass: number[];
}

export interface SeasonTracks {
  tracks: KeepsakeTrack[];
  passLabel: string;
}

export interface PaceChoices {
  reached: Record<string, number>;
  have: number;
  pass: boolean;
  perDay: number | null;
}

export const NO_CHOICES: PaceChoices = Object.freeze({ reached: {}, have: 0, pass: false, perDay: null });

export type StillFits =
  | { kind: "none" }
  | { kind: "named"; names: string[] }
  | { kind: "some"; count: number; of: number };

export type PaceResult =
  | { kind: "done"; free: boolean }
  | { kind: "finish"; need: number; earn: number; days: number; spare: number }
  | { kind: "short"; need: number; earn: number; days: number; short: number; still: StillFits };

function isLocalized(cell: DataCell | undefined): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function firstItem(cell: DataCell | undefined): DataItem | undefined {
  return Array.isArray(cell) ? cell[0] : undefined;
}

function inOrder(costs: Map<number, number>, from: number): number[] | null {
  const stages = [...costs.keys()].sort((a, b) => a - b);
  if (stages.some((stage, at) => stage !== from + at)) return null;
  return stages.map((stage) => costs.get(stage) ?? 0);
}

export function readSeasonTracks(table: DataTable | null, locale: Locale): SeasonTracks | null {
  const section = table?.sections.find((each) => each.id === KEEPSAKES_SECTION);
  if (!section || !Array.isArray(section.rows)) return null;
  const found = new Map<string, { name: string; free: Map<number, number>; pass: Map<number, number> }>();
  let passLabel = "";
  for (const row of section.rows) {
    const neighbor = firstItem(row.neighbor);
    const id = neighbor?.ref ?? (neighbor ? localize(neighbor.name, "eng") : "");
    if (!neighbor || !id || typeof row.stage !== "number" || !isLocalized(row.track)) continue;
    const free = localize(row.track, "eng").trim().toLowerCase() === FREE_TRACK;
    if (!free && !passLabel) passLabel = localize(row.track, locale);
    if (typeof row.cost !== "number" || row.cost <= 0) continue;
    const entry = found.get(id) ?? { name: localize(neighbor.name, locale), free: new Map(), pass: new Map() };
    (free ? entry.free : entry.pass).set(row.stage, row.cost);
    found.set(id, entry);
  }
  const tracks: KeepsakeTrack[] = [];
  for (const [id, entry] of found) {
    const free = inOrder(entry.free, 1);
    const pass = free && inOrder(entry.pass, free.length + 1);
    if (!free || !pass || free.length === 0 || !entry.name) return null;
    tracks.push({ id, name: entry.name, free, pass });
  }
  return tracks.length > 0 && passLabel ? { tracks, passLabel } : null;
}

function setsOf(section: DataSection | undefined): Map<number, number> {
  const sets = new Map<number, number>();
  for (const row of section?.rows ?? []) {
    if (typeof row.set !== "number" || row.note) continue;
    sets.set(row.set, (sets.get(row.set) ?? 0) + (firstItem(row.reward)?.qty ?? 0));
  }
  return sets;
}

export function dailyAmount(table: DataTable | null): number | null {
  const amounts = [...setsOf(table?.sections.find((each) => each.id === FOOTPRINTS_SECTION)).values()];
  const most = Math.max(0, ...amounts);
  return most > 0 ? most : null;
}

export function topStage(track: KeepsakeTrack, pass: boolean): number {
  return track.free.length + (pass ? track.pass.length : 0);
}

function stageReached(track: KeepsakeTrack, choices: PaceChoices): number {
  const reached = choices.reached[track.id];
  const whole = typeof reached === "number" && Number.isFinite(reached) ? Math.floor(reached) : 0;
  return Math.min(topStage(track, choices.pass), Math.max(0, whole));
}

export function trackLeft(track: KeepsakeTrack, choices: PaceChoices): number {
  const costs = choices.pass ? [...track.free, ...track.pass] : track.free;
  return costs.slice(stageReached(track, choices)).reduce((sum, cost) => sum + cost, 0);
}

export function startingPerDay(daily: number, pass: boolean): number {
  return daily + (pass ? PASS_DAILY_BONUS : 0);
}

export function perDayOf(choices: PaceChoices, daily: number): number {
  return choices.perDay ?? startingPerDay(daily, choices.pass);
}

export function withoutUsualPerDay(choices: PaceChoices, daily: number): PaceChoices {
  return choices.perDay === startingPerDay(daily, choices.pass) ? { ...choices, perDay: null } : choices;
}

export function withPerDay(choices: PaceChoices, daily: number, perDay: number): PaceChoices {
  return withoutUsualPerDay({ ...choices, perDay }, daily);
}

function setsThatFit(lefts: readonly number[], size: number, budget: number, from = 0): number {
  if (size === 0) return 1;
  let found = 0;
  for (let at = from; at <= lefts.length - size && found < 2; at += 1) {
    if (lefts[at] <= budget) found += setsThatFit(lefts, size - 1, budget - lefts[at], at + 1);
  }
  return found;
}

function stillFits(open: readonly { name: string; left: number }[], budget: number): StillFits {
  const cheapest = [...open].sort((a, b) => a.left - b.left);
  const names: string[] = [];
  let spent = 0;
  for (const each of cheapest) {
    if (spent + each.left > budget) break;
    spent += each.left;
    names.push(each.name);
  }
  if (names.length === 0) return { kind: "none" };
  const forced = setsThatFit(cheapest.map((each) => each.left), names.length, budget) === 1;
  if (!forced) return { kind: "some", count: names.length, of: open.length };
  return { kind: "named", names: open.filter((each) => names.includes(each.name)).map((each) => each.name) };
}

export function earningDays(endMs: number, nowMs: number, resetHour: number, doneToday: boolean): number {
  const reset = resetHour * HOUR_MS;
  const today = Math.floor((nowMs - reset) / DAY_MS) * DAY_MS + reset;
  const whole = Math.max(0, Math.floor((endMs + 1000 - today) / DAY_MS));
  return doneToday ? Math.max(0, whole - 1) : whole;
}

export function seasonPace(tracks: readonly KeepsakeTrack[], choices: PaceChoices, daily: number, days: number): PaceResult {
  const left = tracks.map((track) => ({ name: track.name, left: trackLeft(track, choices) }));
  const total = left.reduce((sum, each) => sum + each.left, 0);
  if (total === 0) return { kind: "done", free: !choices.pass && tracks.some((track) => track.pass.length > 0) };
  const have = Math.max(0, choices.have);
  const earn = Math.max(0, perDayOf(choices, daily)) * Math.max(0, days);
  const budget = have + earn;
  const need = Math.max(0, total - have);
  if (budget >= total) return { kind: "finish", need, earn, days, spare: budget - total };
  const still = stillFits(left.filter((one) => one.left > 0), budget);
  return { kind: "short", need, earn, days, short: total - budget, still };
}

function wholeUpTo(value: unknown, most: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(most, Math.max(0, Math.floor(value))) : 0;
}

export function asChoices(value: unknown): PaceChoices | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Partial<Record<keyof PaceChoices, unknown>>;
  const reached: Record<string, number> = {};
  if (data.reached && typeof data.reached === "object") {
    for (const [id, stage] of Object.entries(data.reached).slice(0, 12)) reached[id] = wholeUpTo(stage, 99);
  }
  return {
    reached,
    have: wholeUpTo(data.have, MOST_HELD),
    pass: data.pass === true,
    perDay: typeof data.perDay === "number" ? wholeUpTo(data.perDay, MOST_A_DAY) : null,
  };
}

export function parseChoices(raw: string | null): PaceChoices | null {
  if (!raw) return null;
  try {
    return asChoices(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function withPass(
  choices: PaceChoices,
  tracks: readonly KeepsakeTrack[],
  pass: boolean,
  daily: number,
): PaceChoices {
  const next = withoutUsualPerDay({ ...withoutUsualPerDay(choices, daily), pass }, daily);
  const reached = Object.fromEntries(tracks.map((track) => [track.id, stageReached(track, next)]));
  return { ...next, reached };
}
