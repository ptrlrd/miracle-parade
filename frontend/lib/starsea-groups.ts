import type { DataCell } from "@/lib/data-tables";
import type { ShownCell, ShownColumn, ShownItem } from "@/lib/data-view";

export interface GroupSource {
  columns: ShownColumn[];
  rows: ShownCell[][];
  source: { rows: Record<string, DataCell>[] };
}

export interface Label {
  key: string;
  label: string;
}

export interface Grid {
  across: Label[];
  down: Label[];
  items: (down: string, across: string) => ShownItem[];
}

function english(cell: DataCell | undefined): string {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? (cell.eng ?? "") : "";
}

function shownText(cell: ShownCell | undefined): string {
  return typeof cell === "string" ? cell : "";
}

function shownItems(cell: ShownCell | undefined): ShownItem[] {
  return Array.isArray(cell) ? cell : [];
}

export function gridOf(section: GroupSource, acrossKey: string, downKey: string, itemKey: string): Grid {
  const at = (key: string) => section.columns.findIndex((column) => column.key === key);
  const [acrossAt, downAt, itemAt] = [at(acrossKey), at(downKey), at(itemKey)];
  const across: Label[] = [];
  const down: Label[] = [];
  const cells = new Map<string, ShownItem[]>();
  section.rows.forEach((row, index) => {
    const raw = section.source.rows[index] ?? {};
    const acrossName = english(raw[acrossKey]);
    const downName = english(raw[downKey]);
    if (!acrossName || !downName) return;
    if (!across.some((entry) => entry.key === acrossName)) {
      across.push({ key: acrossName, label: shownText(row[acrossAt]) });
    }
    if (!down.some((entry) => entry.key === downName)) {
      down.push({ key: downName, label: shownText(row[downAt]) });
    }
    const place = `${downName}\u0000${acrossName}`;
    cells.set(place, [...(cells.get(place) ?? []), ...shownItems(row[itemAt])]);
  });
  return { across, down, items: (downName, acrossName) => cells.get(`${downName}\u0000${acrossName}`) ?? [] };
}

const LEVEL_ORDER = ["Expert", "Enthusiast", "Weak"];

function levelRank(key: string): number {
  const at = LEVEL_ORDER.indexOf(key);
  return at < 0 ? LEVEL_ORDER.length : at;
}

export function skillGrid(
  section: GroupSource,
  skills: readonly string[],
  neighborKey: string,
): Grid {
  const at = (key: string) => section.columns.findIndex((column) => column.key === key);
  const neighborAt = at(neighborKey);
  const levels: Label[] = [];
  const cells = new Map<string, ShownItem[]>();
  for (const skill of skills) {
    const skillAt = at(skill);
    section.rows.forEach((row, index) => {
      const level = english(section.source.rows[index]?.[skill]);
      if (!level) return;
      if (!levels.some((entry) => entry.key === level)) {
        levels.push({ key: level, label: shownText(row[skillAt]) });
      }
      const place = `${skill}\u0000${level}`;
      cells.set(place, [...(cells.get(place) ?? []), ...shownItems(row[neighborAt])]);
    });
  }
  const down: Label[] = skills.flatMap((skill) => {
    const column = section.columns[at(skill)];
    return column ? [{ key: skill, label: column.label }] : [];
  });
  return { across: [...levels].sort((a, b) => levelRank(a.key) - levelRank(b.key)), down, items: (skill, level) => cells.get(`${skill}\u0000${level}`) ?? [] };
}
