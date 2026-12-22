export type ArborKind = "plots" | "neighbors" | "fruit" | "lucasprout" | "ecology" | "meadow" | "weather" | "other";

export interface ArborItem {
  name: string;
  qty?: number;
  href?: string;
  icon?: string;
}

export interface ArborViewOption {
  name: string;
  kind: ArborKind;
  href?: string;
  icon?: string;
  milestone: string;
  cost: ArborItem[];
}

export interface ArborViewLevel {
  level: number;
  options: ArborViewOption[];
  reward: ArborItem[];
}

export interface ArborViewRow {
  level: number;
  option: ArborViewOption;
  reward: ArborItem[];
}

export interface ArborTotal {
  name: string;
  qty: number;
  icon?: string;
}

export type ArborFilter = "all" | "remaining" | "done";

export const PREVIEW_ROWS = 10;

export function arborKind(english: string): ArborKind {
  if (/^Ecology:/.test(english)) return "ecology";
  if (english === "Lucasprout") return "lucasprout";
  if (english === "Luca Fruit Slot") return "fruit";
  if (/^Luca:/.test(english)) return "meadow";
  if (english === "Farm Plots" || english === "Farming Feature") return "plots";
  if (english === "Neighbor Capacity") return "neighbors";
  if (english === "Weather" || english === "Meteor Shower") return "weather";
  return "other";
}

export function groupArborRows(rows: readonly ArborViewRow[]): ArborViewLevel[] {
  const byLevel = new Map<number, ArborViewLevel>();
  for (const row of rows) {
    const found = byLevel.get(row.level);
    if (found) found.options.push(row.option);
    else byLevel.set(row.level, { level: row.level, options: [row.option], reward: row.reward });
  }
  return [...byLevel.values()].sort((a, b) => a.level - b.level);
}

function optionCost(option: ArborViewOption): number {
  return option.cost.reduce((sum, item) => sum + (item.qty ?? 0), 0);
}

export function remainingTotals(levels: readonly ArborViewLevel[], reached: number): ArborTotal[] {
  const totals = new Map<string, ArborTotal>();
  for (const level of levels) {
    if (level.level <= reached) continue;
    const priciest = level.options.reduce((best, each) => (optionCost(each) > optionCost(best) ? each : best));
    for (const item of priciest.cost) {
      const found = totals.get(item.name);
      const qty = item.qty ?? 0;
      if (found) found.qty += qty;
      else totals.set(item.name, { name: item.name, qty, ...(item.icon ? { icon: item.icon } : {}) });
    }
  }
  return [...totals.values()];
}

export function matchesFilter(level: number, reached: number, filter: ArborFilter): boolean {
  if (filter === "remaining") return level > reached;
  if (filter === "done") return level <= reached;
  return true;
}

export function previewLevels(
  levels: readonly number[],
  reached: number,
  filter: ArborFilter,
  all: boolean,
): Set<number> {
  const shown = levels.filter((level) => matchesFilter(level, reached, filter));
  if (all) return new Set(shown);
  if (filter === "done") return new Set(shown.slice(-PREVIEW_ROWS));
  if (filter === "remaining") return new Set(shown.slice(0, PREVIEW_ROWS));
  const from = shown.findIndex((level) => level >= reached);
  const start = Math.max(0, from);
  return new Set(shown.slice(start, start + PREVIEW_ROWS + 1));
}
