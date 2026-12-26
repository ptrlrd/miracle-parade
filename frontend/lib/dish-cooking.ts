import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

const COOKING_ROWS = "dishes";
const EFFECT_ROWS = "dish-effects";
const GLOSSARY_ROWS = "meal-effects";
const FEAST_ROWS = "miracle-feasts";

type Row = Record<string, DataCell>;

export interface DishEffect {
  name: string;
  chance: number | null;
  what: string;
  length: string;
  gift: string;
  giftChance: number | null;
}

export interface DishFeast {
  type: string;
  feast: DataItem | null;
  isFeast: boolean;
}

export interface DishCooking {
  effect: DishEffect | null;
  feast: DishFeast | null;
}

function rowsOf(table: DataTable, id: string): Row[] {
  return table.sections.find((section) => section.id === id)?.rows ?? [];
}

function localized(cell: DataCell): Localized | undefined {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : undefined;
}

function number(cell: DataCell): number | null {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : null;
}

function items(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function english(cell: DataCell): string {
  return (localized(cell)?.eng ?? "").trim();
}

function ownRow(rows: Row[], id: string): Row | undefined {
  return rows.find((row) => items(row.dish).some((item) => item.ref === id));
}

function effectOf(table: DataTable, id: string, locale: Locale): DishEffect | null {
  const row = ownRow(rowsOf(table, EFFECT_ROWS), id);
  if (!row) return null;
  const name = localize(localized(row.effect), locale);
  const gift = localize(localized(row.gift), locale);
  if (!name && !gift) return null;
  const meaning = rowsOf(table, GLOSSARY_ROWS).find((each) => english(each.effect) === english(row.effect));
  return {
    name,
    chance: name ? number(row.chance) : null,
    what: meaning ? localize(localized(meaning.what), locale) : "",
    length: meaning ? localize(localized(meaning.length), locale) : "",
    gift,
    giftChance: gift ? number(row.gift_chance) : null,
  };
}

function feastOf(table: DataTable, id: string, locale: Locale): DishFeast | null {
  const own = ownRow(rowsOf(table, COOKING_ROWS), id);
  const type = english(own?.type);
  if (!own || !type) return null;
  const feasts = rowsOf(table, FEAST_ROWS).find((row) => english(row.type) === type);
  const feast = items(feasts?.feast)[0] ?? null;
  const isFeast = items(feasts?.feast).some((item) => item.ref === id);
  if (!feast) return null;
  return { type: localize(localized(own.type), locale), feast, isFeast };
}

export interface FeastFacts {
  type: string;
  strength: number | null;
  price: number | null;
}

export function feastFacts(table: DataTable | null, id: string, locale: Locale): FeastFacts | null {
  const row = table && rowsOf(table, FEAST_ROWS).find((each) => items(each.feast).some((item) => item.ref === id));
  const type = row ? localize(localized(row.type), locale) : "";
  return row && type ? { type, strength: number(row.strength), price: number(row.price) } : null;
}

export function dishCooking(table: DataTable | null, id: string, locale: Locale): DishCooking {
  if (!table) return { effect: null, feast: null };
  return { effect: effectOf(table, id, locale), feast: feastOf(table, id, locale) };
}
