import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataSection, DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import type { Entity, Localized } from "@/types/game-data";

export const VIGNETTES_TABLE = "vignettes";
export const SKILL_SECTION = "decorating-skill";
export const STAR_LEVELS = [1, 2, 3] as const;

export interface TileItem {
  name: string;
  qty?: number;
  href?: string;
  icon?: string;
}

export interface VignetteTile {
  id: string;
  group: string;
  number: number | null;
  special: boolean;
  name: string;
  stars: number | null;
  size: string;
  items: TileItem[];
  needs: string[];
  rules: string[];
  attracts: TileItem[];
  neighbors: TileItem[];
  rewards: TileItem[];
}

export interface VignetteGroup {
  id: string;
  title: string;
  tiles: VignetteTile[];
}

export interface SkillLevel {
  level: number;
  title: string;
  unlocks: string[];
  rewards: TileItem[];
  blueprints: number | null;
}

export interface FieldLabels {
  stars: string;
  size: string;
  items: string;
  other: string;
  rules: string;
  attracts: string;
  reward: string;
  neighbor: string;
  level: string;
  unlocks: string;
  blueprints: string;
}

const LABEL_KEYS: readonly (keyof FieldLabels)[] = [
  "stars",
  "size",
  "items",
  "other",
  "rules",
  "attracts",
  "reward",
  "neighbor",
  "level",
  "unlocks",
  "blueprints",
];

const SPLIT = /\s*[;；]\s*/;

export function splitLines(text: string): string[] {
  return text
    .split(SPLIT)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function textOf(cell: DataCell, locale: Locale): string {
  if (typeof cell === "string") return cell;
  if (typeof cell === "number") return String(cell);
  return isLocalized(cell) ? localize(cell, locale) : "";
}

function numberOf(cell: DataCell): number | null {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : null;
}

function itemsOf(
  cell: DataCell,
  locale: Locale,
  lookup: (id: string) => Entity | undefined,
): TileItem[] {
  if (!Array.isArray(cell)) return [];
  return cell.map((item: DataItem) => {
    const entity = item.ref ? lookup(item.ref) : undefined;
    return {
      name: entity ? localize(entity.name, locale) : localize(item.name, locale),
      ...(item.qty !== undefined && item.qty !== 1 ? { qty: item.qty } : {}),
      ...(entity ? { href: entityHref(entity) } : {}),
      ...(entity?.icon ? { icon: entity.icon } : {}),
    };
  });
}

export function tileIds(names: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name, at) => {
    const base = slugify(name) || `vignette-${at + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  });
}

export function orderTiles<T extends { number: number | null; special: boolean }>(tiles: readonly T[]): T[] {
  const rank = (tile: T) => (tile.special ? 2 : tile.number === null ? 1 : 0);
  return [...tiles].sort(
    (a, b) => rank(a) - rank(b) || (rank(a) === 0 ? (a.number ?? 0) - (b.number ?? 0) : 0),
  );
}

export function shapeVignettes(
  table: DataTable,
  locale: Locale,
  lookup: (id: string) => Entity | undefined,
): VignetteGroup[] {
  const sections = table.sections.filter((section) => section.id !== SKILL_SECTION);
  const english = sections.flatMap((section) => section.rows.map((row) => textOf(row.name, "eng")));
  const ids = tileIds(english);
  let at = 0;
  return sections
    .map((section: DataSection) => {
      const tiles = section.rows.flatMap((row): VignetteTile[] => {
        const id = ids[at++];
        const name = textOf(row.name, locale);
        if (!name) return [];
        return [
          {
            id,
            group: section.id,
            number: numberOf(row.number),
            special: textOf(row.special, "eng") !== "",
            name,
            stars: numberOf(row.stars),
            size: textOf(row.size, locale),
            items: itemsOf(row.items, locale, lookup),
            needs: splitLines(textOf(row.other, locale)),
            rules: splitLines(textOf(row.rules, locale)),
            attracts: itemsOf(row.attracts, locale, lookup),
            neighbors: itemsOf(row.neighbor, locale, lookup),
            rewards: itemsOf(row.reward, locale, lookup),
          },
        ];
      });
      return { id: section.id, title: localize(section.title, locale), tiles: orderTiles(tiles) };
    })
    .filter((group) => group.tiles.length > 0);
}

export function skillLevels(
  table: DataTable,
  locale: Locale,
  lookup: (id: string) => Entity | undefined,
): SkillLevel[] {
  const section = table.sections.find((candidate) => candidate.id === SKILL_SECTION);
  if (!section) return [];
  return section.rows
    .flatMap((row): SkillLevel[] => {
      const level = numberOf(row.level);
      if (level === null) return [];
      return [
        {
          level,
          title: textOf(row.title, locale),
          unlocks: splitLines(textOf(row.unlocks, locale)),
          rewards: itemsOf(row.reward, locale, lookup),
          blueprints: numberOf(row.blueprints),
        },
      ];
    })
    .sort((a, b) => a.level - b.level);
}

export function fieldLabels(table: DataTable, locale: Locale): Partial<FieldLabels> {
  const labels: Partial<FieldLabels> = {};
  for (const section of table.sections) {
    for (const column of section.columns) {
      const key = column.key as keyof FieldLabels;
      if (LABEL_KEYS.includes(key) && !labels[key]) labels[key] = localize(column.label, locale);
    }
  }
  return labels;
}

export function wantedKinds(table: DataTable): string[] {
  const kinds = new Set<string>();
  for (const section of table.sections) {
    for (const row of section.rows) {
      for (const cell of Object.values(row)) {
        if (!Array.isArray(cell)) continue;
        for (const item of cell) if (item.ref) kinds.add(item.ref.split(".")[0]);
      }
    }
  }
  return [...kinds];
}

export type OpenOrigin = "pushed" | "direct";

export function closeStep(origin: OpenOrigin): "back" | "replace" {
  return origin === "pushed" ? "back" : "replace";
}

export function openTileId(hash: string, tiles: readonly { id: string }[]): string | null {
  const wanted = decodeHash(hash);
  return wanted && tiles.some((tile) => tile.id === wanted) ? wanted : null;
}

function decodeHash(hash: string): string | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function filterTiles<T extends { stars: number | null }>(tiles: readonly T[], stars: number | null): T[] {
  return stars === null ? [...tiles] : tiles.filter((tile) => tile.stars === stars);
}
