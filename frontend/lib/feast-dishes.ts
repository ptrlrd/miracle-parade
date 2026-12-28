import type { DataCell, DataTable } from "@/lib/data-tables";
import type { DishFacts } from "@/lib/dish-index";
import type { Localized } from "@/types/game-data";

const FEAST_ROWS = "miracle-feasts";
const CHANCE_ROWS = "miracle-feast-chance";

export interface FeastPage {
  type: Localized;
  typeKey: string;
  chef: number | null;
  strength: number | null;
  price: number | null;
}

function english(cell: DataCell | undefined): string {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? (cell.eng ?? "").trim() : "";
}

function figure(cell: DataCell | undefined): number | null {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : null;
}

export function feastPage(table: DataTable | null | undefined, id: string): FeastPage | null {
  const rows = (section: string) => table?.sections.find((each) => each.id === section)?.rows ?? [];
  const own = rows(FEAST_ROWS).find((row) => Array.isArray(row.feast) && row.feast.some((item) => item.ref === id));
  const typeKey = english(own?.type);
  if (!own || !typeKey) return null;
  const levels = rows(CHANCE_ROWS).flatMap((row) => {
    const level = figure(row.level);
    return level !== null && english(row.types).split(/\s*,\s*/).includes(typeKey) ? [level] : [];
  });
  return {
    type: own.type as Localized,
    typeKey,
    chef: levels.length > 0 ? Math.min(...levels) : null,
    strength: figure(own.strength),
    price: figure(own.price),
  };
}

export function feastDishes(index: ReadonlyMap<string, DishFacts>, typeKey: string, feastId: string): DishFacts[] {
  return [...index.values()].filter((dish) => dish.type.key === typeKey && dish.id !== feastId);
}

const LAST = Number.MAX_SAFE_INTEGER;

export function byChefThenName(names: ReadonlyMap<string, string>, lang: string) {
  return (a: DishFacts, b: DishFacts) =>
    (a.chef ?? LAST) - (b.chef ?? LAST) || (names.get(a.id) ?? "").localeCompare(names.get(b.id) ?? "", lang);
}
