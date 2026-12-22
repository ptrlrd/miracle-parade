import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { PriceRange } from "@/lib/profit";
import { buildRecipeFinder, type FinderIngredient } from "@/lib/recipe-finder";
import { normalizeQuery } from "@/lib/search-index";
import type { Entity, EntityKind, Localized, Recipe } from "@/types/game-data";

export { CHEF_LEVELS_PATH } from "@/lib/entity-links";
export const OTHER_LEVEL_ANCHOR = "level-other";

const DISHES_SECTION = "dishes";
const LEVELS_SECTION = "chef-levels";
const COOKED_IN = "cooked in";
const CHEF_LEVEL = /chef level\s*(\d+)/i;
const STATION_END = /\s*[·・]\s*/;
const GRADE = /\s*\(\s*(rare|stellar)\s*\)\s*$/;
const GROUP_KEY = "name:";
const FISH_CLASSES = new Set(["freshwater fish", "saltwater fish"]);
const ODD_GRADES = /^(plump|stunted) /;

export interface PartArt {
  id: string;
  kind: EntityKind;
  icon?: string;
  category?: string;
}

export interface DishPart {
  key: string;
  name: string;
  group: boolean;
  art?: PartArt;
}

export interface DishNeed {
  parts: DishPart[];
  qty: number;
}

export interface LevelDish {
  key: string;
  name: string;
  href: string;
  art: PartArt;
  needs: DishNeed[];
  station: string | null;
  price?: PriceRange;
  level: number | null;
}

export interface LevelNote {
  title: string | null;
  requirement: string | null;
  unlocks: string | null;
}

export interface ChefLevelGroup extends LevelNote {
  level: number | null;
  dishes: LevelDish[];
}

export function groupLevel(level: number | null | undefined): number | null {
  return typeof level === "number" && Number.isInteger(level) && level > 0 ? level : null;
}

export function levelAnchor(level: number | null | undefined): string {
  const grouped = groupLevel(level);
  return grouped === null ? OTHER_LEVEL_ANCHOR : `level-${grouped}`;
}

function cellItems(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function localized(cell: DataCell): Localized | undefined {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : undefined;
}

export function plainClass(name: string): string {
  return normalizeQuery(name).replace(GRADE, "").replace(/s$/, "");
}

function artOf(entity: Entity): PartArt {
  return {
    id: entity.id,
    kind: entity.kind,
    ...(entity.icon ? { icon: entity.icon } : {}),
    ...("category" in entity && entity.category ? { category: entity.category } : {}),
  };
}

function classNames(entity: Entity): string[] {
  if (entity.kind === "critter") {
    const name = normalizeQuery(entity.creatureClass?.eng ?? "");
    if (!name) return [];
    return FISH_CLASSES.has(name) ? [name, "fish"] : [name];
  }
  if (entity.kind === "crop" || entity.kind === "forage") {
    return (entity.countsAs ?? []).map((each) => normalizeQuery(each.name.eng ?? "")).filter(Boolean);
  }
  return [];
}

export function groupArt(entities: readonly Entity[]): Map<string, PartArt> {
  const ranked = entities
    .filter((entity) => entity.icon && classNames(entity).length > 0)
    .sort((a, b) => {
      const odd = (entity: Entity) => (ODD_GRADES.test(normalizeQuery(entity.name.eng ?? "")) ? 1 : 0);
      return odd(a) - odd(b) || a.catalogNo - b.catalogNo;
    });
  const art = new Map<string, PartArt>();
  for (const entity of ranked) {
    for (const name of classNames(entity)) {
      const key = plainClass(name);
      if (!art.has(key)) art.set(key, artOf(entity));
    }
  }
  return art;
}

function partFor(key: string, ingredient: FinderIngredient | undefined, groups: Map<string, PartArt>): DishPart {
  const name = ingredient?.name ?? key;
  if (ingredient?.kind) {
    return {
      key,
      name,
      group: false,
      art: {
        id: ingredient.key,
        kind: ingredient.kind,
        ...(ingredient.icon ? { icon: ingredient.icon } : {}),
        ...(ingredient.category ? { category: ingredient.category } : {}),
      },
    };
  }
  const art = key.startsWith(GROUP_KEY) ? groups.get(plainClass(key.slice(GROUP_KEY.length))) : undefined;
  return { key, name, group: true, ...(art ? { art } : {}) };
}

interface CookingRow {
  chef?: number;
  station?: Localized;
}

function cookingRows(cooking: DataTable | null | undefined): Map<string, CookingRow> {
  const rows = new Map<string, CookingRow>();
  const section = cooking?.sections.find((each) => each.id === DISHES_SECTION);
  for (const row of section?.rows ?? []) {
    const station = localized(row.cookware);
    for (const dish of cellItems(row.dish)) {
      if (!dish.ref || rows.has(dish.ref)) continue;
      rows.set(dish.ref, station ? { station } : {});
    }
  }
  return rows;
}

export function levelNotes(cooking: DataTable | null | undefined, locale: Locale): Map<number, LevelNote> {
  const notes = new Map<number, LevelNote>();
  const section = cooking?.sections.find((each) => each.id === LEVELS_SECTION);
  for (const row of section?.rows ?? []) {
    const level = row.level;
    if (typeof level !== "number" || !Number.isFinite(level)) continue;
    notes.set(level, {
      title: localize(localized(row.title), locale) || null,
      requirement: localize(localized(row.requirement), locale) || null,
      unlocks: localize(localized(row.unlocks), locale) || null,
    });
  }
  return notes;
}

function cookedIn(recipe: Recipe) {
  return recipe.extra?.find((row) => (row.label.eng ?? "").trim().toLowerCase() === COOKED_IN)?.value;
}

function levelFromExtra(recipe: Recipe): number | undefined {
  const match = CHEF_LEVEL.exec(cookedIn(recipe)?.eng ?? "");
  return match ? Number(match[1]) : undefined;
}

function stationFromExtra(recipe: Recipe, locale: Locale): string {
  return localize(cookedIn(recipe), locale).split(STATION_END)[0]?.trim() ?? "";
}

export interface ChefLevelInput {
  recipes: readonly Recipe[];
  entities: readonly Entity[];
  cooking: DataTable | null | undefined;
  locale: Locale;
}

export function buildLevelDishes(input: ChefLevelInput): LevelDish[] {
  const { locale } = input;
  const finder = buildRecipeFinder(input);
  const ingredients = new Map(finder.ingredients.map((item) => [item.key, item]));
  const groups = groupArt(input.entities);
  const rows = cookingRows(input.cooking);
  const byKey = new Map(input.recipes.map((recipe) => [recipe.id.slice(recipe.id.indexOf(".") + 1), recipe]));
  const dishes: LevelDish[] = [];
  for (const found of finder.recipes) {
    if (found.mode !== "cooking") continue;
    const recipe = byKey.get(found.key);
    if (!recipe) continue;
    const row = rows.get(recipe.id);
    const level = found.chef ?? levelFromExtra(recipe) ?? null;
    const station = (row?.station ? localize(row.station, locale) : "") || stationFromExtra(recipe, locale);
    const price = found.priceRange ?? (found.price === undefined ? undefined : { low: found.price, high: found.price });
    dishes.push({
      key: found.key,
      name: found.name,
      href: found.href,
      art: artOf(recipe),
      needs: found.needs.map((need) => ({
        qty: need.qty,
        parts: need.options.map((key) => partFor(key, ingredients.get(key), groups)),
      })),
      station: station || null,
      ...(price ? { price } : {}),
      level,
    });
  }
  return dishes;
}

export function groupByChefLevel(
  dishes: readonly LevelDish[],
  notes: ReadonlyMap<number, LevelNote>,
  compare: (a: string, b: string) => number,
): ChefLevelGroup[] {
  const byLevel = new Map<number | null, LevelDish[]>();
  for (const dish of dishes) {
    const level = groupLevel(dish.level);
    const list = byLevel.get(level) ?? [];
    list.push(level === dish.level ? dish : { ...dish, level });
    byLevel.set(level, list);
  }
  return [...byLevel.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a - b))
    .map(([level, list]) => ({
      level,
      title: level === null ? null : (notes.get(level)?.title ?? null),
      requirement: level === null ? null : (notes.get(level)?.requirement ?? null),
      unlocks: level === null ? null : (notes.get(level)?.unlocks ?? null),
      dishes: [...list].sort((a, b) => compare(a.name, b.name) || a.key.localeCompare(b.key)),
    }));
}

export function levelRange(groups: readonly ChefLevelGroup[]): { first: number; last: number } | null {
  const levels = groups.flatMap((group) => (group.level === null ? [] : [group.level]));
  return levels.length > 0 ? { first: Math.min(...levels), last: Math.max(...levels) } : null;
}
