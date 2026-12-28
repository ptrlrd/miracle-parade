import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Locale, Localized } from "@/types/game-data";

const DISH_ROWS = "dishes";
const EFFECT_ROWS = "dish-effects";
const LENGTH_ROWS = "meal-effects";
const SECRET = "Secret";
const TIER = /\s+(I{1,3}|IV|V)$/;
const TIER_RANK: Readonly<Record<string, number>> = { I: 1, II: 2, III: 3, IV: 4, V: 5 };

type Row = Record<string, DataCell>;

export interface DishFacts {
  id: string;
  type: { key: string; name: string };
  chef: number | null;
  secret: boolean;
  effect: { family: string; name: string; tier: number; chance: number | null; length: string } | null;
}

function words(cell: DataCell): Localized | undefined {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : undefined;
}

function dishRefs(row: Row): string[] {
  return (Array.isArray(row.dish) ? row.dish : []).flatMap((item: DataItem) => item.ref ?? []);
}

export function dishIndex(table: DataTable | null | undefined, locale: Locale): Map<string, DishFacts> {
  const rowsOf = (id: string): Row[] => table?.sections.find((section) => section.id === id)?.rows ?? [];
  const english = (cell: DataCell) => (words(cell)?.eng ?? "").trim();
  const lengths = new Map(rowsOf(LENGTH_ROWS).map((row) => [english(row.effect), localize(words(row.length), locale)]));
  const effects = new Map<string, DishFacts["effect"]>();
  for (const row of rowsOf(EFFECT_ROWS)) {
    const name = english(row.effect);
    if (!name) continue;
    for (const id of dishRefs(row)) {
      effects.set(id, {
        family: name.replace(TIER, ""),
        name: localize(words(row.effect), locale),
        tier: TIER_RANK[TIER.exec(name)?.[1] ?? ""] ?? 0,
        chance: typeof row.chance === "number" ? row.chance : null,
        length: lengths.get(name) ?? "",
      });
    }
  }
  const found = new Map<string, DishFacts>();
  for (const row of rowsOf(DISH_ROWS)) {
    for (const id of dishRefs(row)) {
      found.set(id, {
        id,
        type: { key: english(row.type), name: localize(words(row.type), locale) },
        chef: typeof row.chef === "number" ? row.chef : null,
        secret: english(row.category) === SECRET,
        effect: effects.get(id) ?? null,
      });
    }
  }
  return found;
}

const LAST = Number.MAX_SAFE_INTEGER;
const byChef = (a: DishFacts, b: DishFacts) => (a.chef ?? LAST) - (b.chef ?? LAST);

export interface DishTypeGroup {
  key: string;
  name: string;
  dishes: DishFacts[];
}

export function dishesByType(index: ReadonlyMap<string, DishFacts>, ids: readonly string[]): DishTypeGroup[] {
  const groups = new Map<string, DishTypeGroup>();
  for (const id of ids) {
    const dish = index.get(id);
    if (!dish) continue;
    const group = groups.get(dish.type.key) ?? { ...dish.type, dishes: [] };
    group.dishes.push(dish);
    groups.set(dish.type.key, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, dishes: group.dishes.sort(byChef) }))
    .sort((a, b) => b.dishes.length - a.dishes.length || a.key.localeCompare(b.key));
}

export function sameEffect(index: ReadonlyMap<string, DishFacts>, id: string): DishFacts[] {
  const own = index.get(id)?.effect;
  if (!own) return [];
  return [...index.values()]
    .filter((dish) => dish.id !== id && dish.effect?.family === own.family)
    .sort(
      (a, b) =>
        (b.effect?.tier ?? 0) - (a.effect?.tier ?? 0) ||
        (b.effect?.chance ?? 0) - (a.effect?.chance ?? 0) ||
        byChef(a, b),
    );
}
