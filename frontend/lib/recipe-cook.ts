import {
  findRecipes,
  inMode,
  type FinderIngredient,
  type FinderRecipe,
  type MissingNeed,
  type RecipeMode,
} from "@/lib/recipe-finder";
import { shortKey } from "@/lib/profit";

export interface CookQuery {
  mode: RecipeMode;
  held: Readonly<Record<string, number>>;
  counting: boolean;
}

export interface Narrowed<T> {
  items: T[];
  ready: number;
  almost: number;
  missing: Map<string, MissingNeed[]>;
}

export function hasHeld(
  ingredients: readonly FinderIngredient[],
  held: Readonly<Record<string, number>>,
  mode: RecipeMode,
): boolean {
  return ingredients.some((item) => inMode(item, mode) && (held[item.key] ?? 0) > 0);
}

export function narrowByHeld<T extends { id: string }>(
  items: readonly T[],
  recipes: readonly FinderRecipe[],
  ingredients: readonly FinderIngredient[],
  query: CookQuery,
): Narrowed<T> {
  const groups = new Map(ingredients.map((item) => [item.key, item]));
  const found = findRecipes(recipes, { ...query, chef: null, sort: "match", groups });
  const ready = new Set(found.ready.map((match) => match.recipe.key));
  const almost = new Map(found.almost.map((match) => [match.recipe.key, match.missing]));
  const readyItems: T[] = [];
  const almostItems: T[] = [];
  const missing = new Map<string, MissingNeed[]>();
  for (const item of items) {
    const key = shortKey(item.id);
    if (ready.has(key)) readyItems.push(item);
    else if (almost.has(key)) {
      almostItems.push(item);
      missing.set(item.id, almost.get(key) ?? []);
    }
  }
  return {
    items: [...readyItems, ...almostItems],
    ready: readyItems.length,
    almost: almostItems.length,
    missing,
  };
}
