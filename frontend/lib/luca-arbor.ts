import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export const ARBOR_TABLE = "luca-arbor";
export const ARBOR_SECTION = "nodes";
export const ARBOR_GUIDE = "/guides/luca-arbor-levels";
export const GALAXY_LEVELS = [4, 14, 20] as const;
export const GALAXY_VERSIONS = 2;
export const ROUTINE_FROM = 5;
export const MAX_PER_DAY = 9999;

export interface ArborNode {
  name: string;
  milestone?: string;
  cost: number;
}

export interface ArborLevel {
  level: number;
  cost: number;
  options: ArborNode[];
}

export interface ArborData {
  levels: ArborLevel[];
  currency: string | null;
}

export interface ArborState {
  reached: number;
  goal: number | null;
  perDay: number | null;
}

export const EMPTY_ARBOR: ArborState = { reached: 1, goal: null, perDay: null };

export interface ArborStep {
  level: ArborLevel;
  total: number;
}

export interface ArborPlan {
  steps: ArborStep[];
  luca: number;
}

export interface ArborHighlight {
  key: string;
  levels: ArborLevel[];
}

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function costItems(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

export function buildArborNodes(table: DataTable | null | undefined, locale: Locale): ArborNode[] {
  const section = table?.sections.find((each) => each.id === ARBOR_SECTION);
  const nodes: ArborNode[] = [];
  for (const row of section?.rows ?? []) {
    if (!isLocalized(row.node)) continue;
    const name = localize(row.node, locale);
    if (!name) continue;
    const milestone = isLocalized(row.milestone) ? localize(row.milestone, locale) : "";
    const cost = costItems(row.cost).reduce(
      (sum, item) => sum + (typeof item.qty === "number" && item.qty > 0 ? item.qty : 0),
      0,
    );
    nodes.push({ name, cost, ...(milestone ? { milestone } : {}) });
  }
  return nodes;
}

export function arborCurrency(table: DataTable | null | undefined, locale: Locale): string | null {
  const section = table?.sections.find((each) => each.id === ARBOR_SECTION);
  for (const row of section?.rows ?? []) {
    const name = costItems(row.cost)[0]?.name;
    if (name) return localize(name, locale) || null;
  }
  return null;
}

export function buildArborLevels(nodes: readonly ArborNode[]): ArborLevel[] {
  const versions = GALAXY_LEVELS.length * GALAXY_VERSIONS;
  const paired = nodes.length > versions ? nodes.slice(-versions) : [];
  const trunk = nodes.slice(0, nodes.length - paired.length);
  const pairs = GALAXY_LEVELS.map((_, at) =>
    paired.slice(at * GALAXY_VERSIONS, (at + 1) * GALAXY_VERSIONS),
  ).filter((pair) => pair.length > 0);

  const levels: ArborLevel[] = [];
  const push = (options: ArborNode[]) =>
    levels.push({
      level: levels.length + 1,
      cost: Math.max(...options.map((option) => option.cost)),
      options,
    });
  let next = 0;
  for (const node of trunk) {
    while (next < pairs.length && GALAXY_LEVELS[next] === levels.length + 1) push(pairs[next++]);
    push([node]);
  }
  while (next < pairs.length) push(pairs[next++]);
  return levels;
}

export function buildArborData(table: DataTable | null | undefined, locale: Locale): ArborData {
  return {
    levels: buildArborLevels(buildArborNodes(table, locale)),
    currency: arborCurrency(table, locale),
  };
}

function whole(value: unknown, least: number, most: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.floor(value);
  return rounded >= least && rounded <= most ? rounded : null;
}

export function parseArborState(raw: string | null): ArborState {
  if (!raw) return EMPTY_ARBOR;
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof ArborState, unknown>> | null;
    if (!data || typeof data !== "object") return EMPTY_ARBOR;
    return {
      reached: whole(data.reached, 1, 999) ?? 1,
      goal: whole(data.goal, 1, 999),
      perDay: whole(data.perDay, 1, MAX_PER_DAY),
    };
  } catch {
    return EMPTY_ARBOR;
  }
}

export function clampReached(reached: number, levels: readonly ArborLevel[]): number {
  return Math.min(Math.max(1, Math.floor(reached)), Math.max(1, levels.length));
}

export function arborHighlights(levels: readonly ArborLevel[]): ArborHighlight[] {
  const seen = new Map<string, number>();
  const keyOf = (level: ArborLevel) => level.options.map((option) => option.name).join("|");
  for (const level of levels) seen.set(keyOf(level), (seen.get(keyOf(level)) ?? 0) + 1);
  const groups = new Map<string, ArborLevel[]>();
  for (const level of levels) {
    const key = keyOf(level);
    if ((seen.get(key) ?? 0) >= ROUTINE_FROM) continue;
    if (!level.options.some((option) => option.milestone)) continue;
    groups.set(key, [...(groups.get(key) ?? []), level]);
  }
  return [...groups].map(([key, grouped]) => ({ key, levels: grouped }));
}

export function highlightsAhead(
  highlights: readonly ArborHighlight[],
  reached: number,
): ArborHighlight[] {
  return highlights
    .map((highlight) => ({
      key: highlight.key,
      levels: highlight.levels.filter((level) => level.level > reached),
    }))
    .filter((highlight) => highlight.levels.length > 0);
}

export function resolveGoal(
  state: ArborState,
  levels: readonly ArborLevel[],
  highlights: readonly ArborHighlight[],
): number | null {
  const reached = clampReached(state.reached, levels);
  if (reached >= levels.length) return null;
  if (state.goal !== null && state.goal > reached && state.goal <= levels.length) return state.goal;
  return highlightsAhead(highlights, reached)[0]?.levels[0].level ?? levels.length;
}

export function planTo(levels: readonly ArborLevel[], reached: number, goal: number | null): ArborPlan {
  const steps: ArborStep[] = [];
  let total = 0;
  for (const level of levels) {
    if (goal === null || level.level <= reached || level.level > goal) continue;
    total += level.cost;
    steps.push({ level, total });
  }
  return { steps, luca: total };
}

export function daysFor(luca: number, perDay: number | null): number | null {
  if (perDay === null || perDay <= 0) return null;
  return Math.ceil(luca / perDay);
}

export function joinOptionNames(names: readonly string[], either: string): string {
  const unique = [...new Set(names)];
  if (unique.length < 2) return unique.join(either);
  const prefix = /^.+?[:：]\s*/.exec(unique[0])?.[0];
  const sharedPrefix = prefix && unique.every((name) => name.startsWith(prefix) && name.length > prefix.length);
  const bodies = sharedPrefix ? unique.map((name) => name.slice(prefix.length)) : unique;
  const words = bodies.map((body) => body.split(" "));
  let tail = 0;
  while (
    words.every((parts) => parts.length - tail > 1) &&
    words.every((parts) => parts[parts.length - 1 - tail] === words[0][words[0].length - 1 - tail])
  ) {
    tail += 1;
  }
  const suffix = tail > 0 ? ` ${words[0].slice(words[0].length - tail).join(" ")}` : "";
  const heads = words.map((parts) => parts.slice(0, parts.length - tail).join(" "));
  return `${sharedPrefix ? prefix : ""}${heads.join(either)}${suffix}`;
}
