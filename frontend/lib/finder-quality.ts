import { gradeOfNeed, withoutGradeNote, type FinderGrade } from "@/lib/finder-grade";
import { covers, type FinderIngredient, type FinderRecipe, type RecipeNeed } from "@/lib/recipe-finder";

export interface GradeShortfall {
  grade: FinderGrade;
  slots: string[];
  held: string;
}

export interface GradeWarning {
  grade: FinderGrade;
  slots: string[];
  held: string;
}

type Ingredients = ReadonlyMap<string, FinderIngredient>;

function slotNames(need: RecipeNeed, ingredients: Ingredients, graded: boolean): string[] {
  return need.options.map((key) => {
    const shown = ingredients.get(key)?.name ?? key.replace(/^name:/, "");
    return graded ? withoutGradeNote(shown) : shown;
  });
}

function heldKeys(held: Readonly<Record<string, number>>): string[] {
  return Object.keys(held).filter((key) => held[key] > 0);
}

export function gradeShortfall(
  need: RecipeNeed,
  held: Readonly<Record<string, number>>,
  ingredients: Ingredients,
): GradeShortfall | null {
  const grade = gradeOfNeed(need);
  if (!grade) return null;
  const plain = (need.accepts ?? [])
    .filter((key) => key.startsWith("class:") && key.endsWith(`#${grade}`))
    .map((key) => key.slice(0, -2));
  if (plain.length === 0) return null;
  for (const key of heldKeys(held)) {
    const item = ingredients.get(key);
    if (!item || (item.grade ?? 0) >= grade || covers(need, key, ingredients)) continue;
    if ((item.groups ?? []).some((group) => plain.includes(group))) {
      return { grade, slots: slotNames(need, ingredients, true), held: item.name };
    }
  }
  return null;
}

export function gradeWarning(
  recipe: FinderRecipe,
  held: Readonly<Record<string, number>>,
  ingredients: Ingredients,
): GradeWarning | null {
  const keys = heldKeys(held);
  for (const need of recipe.needs) {
    if (!need.accepts?.some((key) => key.startsWith("class:"))) continue;
    const slotGrade = gradeOfNeed(need) ?? 0;
    const filling = keys.filter((key) => covers(need, key, ingredients));
    if (filling.length === 0) continue;
    const grades: number[] = filling.map((key) => ingredients.get(key)?.grade ?? 0);
    if (grades.some((grade) => grade <= slotGrade)) continue;
    const at = grades.indexOf(Math.min(...grades));
    const item = ingredients.get(filling[at]);
    const grade = item?.grade;
    if (!item || !grade) continue;
    return { grade, slots: slotNames(need, ingredients, slotGrade > 0), held: item.name };
  }
  return null;
}
