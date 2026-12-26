import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import type { Localized } from "@/types/game-data";

export interface BreedingPair {
  a: string;
  b: string;
  result: string;
}

export interface BreedingStep {
  a: string;
  b: string;
  result: string;
}

export interface BreedingRoute {
  steps: BreedingStep[];
  seeds: string[];
  unknown: string[];
}

export interface FlowerColor {
  key: string;
  item: DataItem;
  tier: Localized;
  seed: boolean;
  seedName?: string;
}

export interface FlowerSpecies {
  key: string;
  name: Localized;
  colors: FlowerColor[];
  pairs: BreedingPair[];
}

export const MAX_ROUTES = 8;
const MAX_VISITS = 4000;

function samePair(pair: BreedingPair, a: string, b: string): boolean {
  return (pair.a === a && pair.b === b) || (pair.a === b && pair.b === a);
}

export function pairResults(pairs: readonly BreedingPair[], a: string, b: string): string[] {
  const results: string[] = [];
  for (const pair of pairs) {
    if (samePair(pair, a, b) && !results.includes(pair.result)) results.push(pair.result);
  }
  return results;
}

function distinctRecipes(pairs: readonly BreedingPair[], result: string): BreedingPair[] {
  const recipes: BreedingPair[] = [];
  for (const pair of pairs) {
    if (pair.result !== result) continue;
    if (!recipes.some((known) => samePair(known, pair.a, pair.b))) recipes.push(pair);
  }
  return recipes;
}

function union(first: readonly string[], second: readonly string[]): string[] {
  return [...first, ...second.filter((value) => !first.includes(value))];
}

function join(first: BreedingRoute, second: BreedingRoute, step: BreedingStep): BreedingRoute {
  const merged = [...first.steps];
  for (const next of second.steps) {
    if (!merged.some((known) => known.result === next.result)) merged.push(next);
  }
  const needed = new Set([step.a, step.b]);
  const made = new Set<string>();
  const steps: BreedingStep[] = [step];
  for (const earlier of merged.reverse()) {
    if (!needed.has(earlier.result)) continue;
    needed.add(earlier.a);
    needed.add(earlier.b);
    made.add(earlier.result);
    steps.unshift(earlier);
  }
  const bought = (color: string) => needed.has(color) && !made.has(color);
  return {
    steps,
    seeds: union(first.seeds, second.seeds).filter(bought),
    unknown: union(first.unknown, second.unknown).filter(bought),
  };
}

function sameRoute(first: BreedingRoute, second: BreedingRoute): boolean {
  return (
    first.steps.length === second.steps.length &&
    first.steps.every((step) =>
      second.steps.some((other) => other.result === step.result && samePair(other, step.a, step.b)),
    )
  );
}

export function breedingRoutes(
  target: string,
  pairs: readonly BreedingPair[],
  isSeed: (color: string) => boolean,
  limit: number = MAX_ROUTES,
): BreedingRoute[] {
  let visits = 0;

  const viaRecipes = (color: string, path: readonly string[]): BreedingRoute[] => {
    const routes: BreedingRoute[] = [];
    const inside = [...path, color];
    for (const recipe of distinctRecipes(pairs, color)) {
      if (routes.length >= limit) break;
      if (inside.includes(recipe.a) || inside.includes(recipe.b)) continue;
      const step = { a: recipe.a, b: recipe.b, result: color };
      const first = reach(recipe.a, inside);
      if (recipe.a === recipe.b) {
        for (const route of first) routes.push(join(route, route, step));
        continue;
      }
      const second = reach(recipe.b, inside);
      for (const left of first) {
        for (const right of second) {
          const route = join(left, right, step);
          if (routes.length < limit && !routes.some((known) => sameRoute(known, route))) {
            routes.push(route);
          }
        }
      }
    }
    return routes.slice(0, limit);
  };

  const reach = (color: string, path: readonly string[]): BreedingRoute[] => {
    if (isSeed(color)) return [{ steps: [], seeds: [color], unknown: [] }];
    visits += 1;
    const routes = visits > MAX_VISITS ? [] : viaRecipes(color, path);
    return routes.length > 0 ? routes : [{ steps: [], seeds: [], unknown: [color] }];
  };

  return viaRecipes(target, []);
}

function itemsOf(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function textOf(cell: DataCell): Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : {};
}

function nameKey(name: Localized): string {
  return (name.eng ?? Object.values(name)[0] ?? "").trim().toLowerCase();
}

export function colorKey(item: DataItem): string {
  return nameKey(item.name) || item.ref || "";
}

export function hasBreedingPairs(table: DataTable | null): boolean {
  return Boolean(table?.sections.some((section) => section.id === "pairs" && section.rows.length > 0));
}

export function readFlowerBreeding(table: DataTable | null): FlowerSpecies[] {
  const species = new Map<string, FlowerSpecies>();
  const speciesFor = (name: Localized): FlowerSpecies | null => {
    const key = nameKey(name);
    if (!key) return null;
    let entry = species.get(key);
    if (!entry) {
      entry = { key, name, colors: [], pairs: [] };
      species.set(key, entry);
    }
    if (Object.keys(name).length > Object.keys(entry.name).length) entry.name = name;
    return entry;
  };
  const colorFor = (entry: FlowerSpecies, item: DataItem | undefined): string | null => {
    if (!item) return null;
    const key = colorKey(item);
    if (!key) return null;
    const known = entry.colors.find((color) => color.key === key);
    if (!known) entry.colors.push({ key, item, tier: {}, seed: false });
    else if (!known.item.ref && item.ref) known.item = item;
    return key;
  };

  const sections = table?.sections ?? [];
  for (const row of sections.find((section) => section.id === "colours")?.rows ?? []) {
    const entry = speciesFor(textOf(row.species));
    const item = itemsOf(row.colour)[0];
    if (!entry || !item) continue;
    const key = colorFor(entry, item);
    const color = entry.colors.find((known) => known.key === key);
    if (!color) continue;
    color.tier = textOf(row.tier);
    const seed = itemsOf(row.seed)[0];
    color.seed = seed !== undefined;
    if (seed?.name.eng) color.seedName = seed.name.eng;
  }
  const owner = new Map<string, FlowerSpecies>();
  for (const entry of species.values()) {
    for (const color of entry.colors) owner.set(color.key, entry);
  }
  for (const row of sections.find((section) => section.id === "pairs")?.rows ?? []) {
    const named = [row.result, row.parentA, row.parentB].flatMap(itemsOf).map(colorKey);
    const entry =
      named.map((key) => owner.get(key)).find((found) => found !== undefined) ??
      speciesFor(textOf(row.species));
    if (!entry) continue;
    const a = colorFor(entry, itemsOf(row.parentA)[0]);
    const b = colorFor(entry, itemsOf(row.parentB)[0]);
    const result = colorFor(entry, itemsOf(row.result)[0]);
    if (a && b && result) entry.pairs.push({ a, b, result });
  }
  return [...species.values()];
}
