import type { Locale } from "@/i18n/locales";
import type { DataTable } from "@/lib/data-tables";
import { buildArborData, type ArborLevel } from "@/lib/luca-arbor";

const PLOTS_PER_UPGRADE = 5;
const FREE_FRUIT_SLOTS = 3;
const FARM_PLOTS = "Farm Plots";
const FRUIT_SLOT = "Luca Fruit Slot";
const NEIGHBOR_SLOT = "Neighbor Capacity";
const LUCASPROUT = "Lucasprout";
const LEVEL_REWARDS = "level-rewards";

export type UnlockKind = "fruit" | "ecology" | "node";

const PREFIXES: [string, UnlockKind][] = [
  ["Luca:", "fruit"],
  ["Ecology:", "ecology"],
];

export interface UnlockStep {
  level: number;
  names: string[];
}

export interface UnlockGroup {
  key: string;
  kind: UnlockKind;
  name: string;
  steps: UnlockStep[];
}

export interface ArborGlance {
  levels: number;
  luca: number;
  currency: string | null;
  farmPlots: number;
  neighborSlots: number;
  fruitSlots: number;
  lucasprouts: number;
  groups: UnlockGroup[];
}

function kindOf(english: string): UnlockKind {
  return PREFIXES.find(([prefix]) => english.startsWith(prefix))?.[1] ?? "node";
}

function withoutPrefix(name: string): string {
  return name.replace(/^[^:：]*[:：]\s*/, "");
}

function countLevels(levels: readonly ArborLevel[], english: string): number {
  return levels.filter((level) => level.options.some((option) => option.name === english)).length;
}

function lucasproutsBack(table: DataTable): number {
  const rows = table.sections.find((section) => section.id === LEVEL_REWARDS)?.rows ?? [];
  return rows.reduce((sum, row) => {
    const items = Array.isArray(row.reward) ? row.reward : [];
    return (
      sum +
      items
        .filter((item) => item.name.eng === LUCASPROUT)
        .reduce((count, item) => count + (item.qty ?? 0), 0)
    );
  }, 0);
}

function groupUnlocks(english: readonly ArborLevel[], shown: readonly ArborLevel[]): UnlockGroup[] {
  const groups = new Map<string, UnlockGroup>();
  english.forEach((level, at) => {
    const local = shown[at];
    if (!local) return;
    level.options.forEach((option, index) => {
      const kind = kindOf(option.name);
      const key = kind === "node" ? option.name : kind;
      const name = local.options[index]?.name ?? option.name;
      const group = groups.get(key) ?? { key, kind, name, steps: [] };
      groups.set(key, group);
      const label = kind === "node" ? null : withoutPrefix(name);
      const step = group.steps.find((known) => known.level === level.level);
      if (!step) group.steps.push({ level: level.level, names: label ? [label] : [] });
      else if (label && !step.names.includes(label)) step.names.push(label);
    });
  });
  return [...groups.values()];
}

export function arborGlance(table: DataTable | null, locale: Locale): ArborGlance | null {
  if (!table) return null;
  const english = buildArborData(table, "eng").levels;
  if (english.length === 0) return null;
  const { levels: shown, currency } = buildArborData(table, locale);
  return {
    levels: english.length,
    luca: english.reduce((sum, level) => sum + level.cost, 0),
    currency,
    farmPlots: countLevels(english, FARM_PLOTS) * PLOTS_PER_UPGRADE,
    neighborSlots: countLevels(english, NEIGHBOR_SLOT),
    fruitSlots: countLevels(english, FRUIT_SLOT) + FREE_FRUIT_SLOTS,
    lucasprouts: lucasproutsBack(table),
    groups: groupUnlocks(english, shown),
  };
}
