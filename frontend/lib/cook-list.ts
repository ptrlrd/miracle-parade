import { gradeOfNeed, withoutGradeNote, type FinderGrade } from "@/lib/finder-grade";
import { isProduceMeatNeed } from "@/lib/produce-meat";
import {
  classSizes,
  covers,
  type FinderIngredient,
  type HeldGroups,
  type FinderRecipe,
  type RecipeFinderData,
  shareHeld,
  type RecipeNeed,
} from "@/lib/recipe-finder";

export const MAX_SERVINGS = 99;
export const MAX_PICKS = 1000;
const CLASS_PREFIX = "class:";

export const LINE_KINDS = ["exact", "any", "either", "wide"] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export const COOK_SECTIONS = ["ingredients", "materials"] as const;
export type CookSection = (typeof COOK_SECTIONS)[number];

export interface CookPick {
  servings: number;
  name: string;
}

export type CookPicks = Readonly<Record<string, CookPick>>;

export interface CookNeed {
  id: string;
  kind: LineKind;
  section: CookSection;
  options: string[];
  accepts?: string[];
  names: string[];
  grade?: FinderGrade;
  need: number;
}

export interface CookLine extends CookNeed {
  have: number;
  left: number;
}

export type RecipeRowState = "ready" | "unknown" | "unknownMaterials" | "gone";

export interface CookRecipeRow {
  key: string;
  name: string;
  servings: number;
  state: RecipeRowState;
  icon?: string;
  href?: string;
  needs?: CookNeed[];
}

export interface PickedDish {
  key: string;
  name: string;
}

export interface NeedsTotal {
  lines: CookLine[];
  rows: CookRecipeRow[];
  picked: number;
  making: number;
  unknown: PickedDish[];
  gone: PickedDish[];
}

export interface CookIndex {
  recipes: ReadonlyMap<string, FinderRecipe>;
  unrecorded: ReadonlyMap<string, { name: string; href?: string }>;
  siteKeys: ReadonlySet<string> | undefined;
  ingredients: ReadonlyMap<string, FinderIngredient>;
  classSize: ReadonlyMap<string, number>;
}

export type CookFinder = RecipeFinderData;

export function cookIndex(finder: CookFinder, siteKeys?: ReadonlySet<string>): CookIndex {
  const ingredients = new Map(finder.ingredients.map((item) => [item.key, item]));
  return {
    classSize: classSizes(ingredients),
    recipes: new Map(finder.recipes.map((recipe) => [recipe.key, recipe])),
    unrecorded: new Map((finder.unrecorded ?? []).map((dish) => [dish.key, { name: dish.name, href: dish.href }])),
    siteKeys,
    ingredients,
  };
}

export function clampServings(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.min(MAX_SERVINGS, Math.max(1, Math.floor(number)));
}

function lineKind(need: RecipeNeed, section: CookSection, index: CookIndex): LineKind {
  if (section === "materials") return "exact";
  if (isProduceMeatNeed(need)) return "wide";
  if (need.options.length > 1) return "either";
  const classes = (need.accepts ?? []).filter((key) => key.startsWith(CLASS_PREFIX));
  if (classes.length === 0) return "exact";
  if (need.options[0].startsWith("name:")) return "any";
  return classes.some((key) => (index.classSize.get(key) ?? 0) > 1) ? "any" : "exact";
}

function lineId(section: CookSection, need: RecipeNeed): string {
  return `${section}:${need.options.join("|")}::${(need.accepts ?? []).join("|")}`;
}

function lineNames(need: RecipeNeed, grade: FinderGrade | undefined, index: CookIndex): string[] {
  return need.options.map((key) => {
    const shown = index.ingredients.get(key)?.name ?? key.replace(/^name:/, "");
    return grade ? withoutGradeNote(shown) : shown;
  });
}

function recipeNeeds(recipe: FinderRecipe, servings: number, index: CookIndex): CookNeed[] {
  const section: CookSection = recipe.mode === "crafting" ? "materials" : "ingredients";
  return recipe.needs.map((need) => {
    const grade = gradeOfNeed(need);
    return {
      id: lineId(section, need),
      kind: lineKind(need, section, index),
      section,
      options: need.options,
      ...(need.accepts ? { accepts: need.accepts } : {}),
      names: lineNames(need, grade, index),
      ...(grade ? { grade } : {}),
      need: need.qty * servings,
    };
  });
}

export function totalNeeds(picks: CookPicks, index: CookIndex): NeedsTotal {
  const lines = new Map<string, CookLine>();
  const rows: CookRecipeRow[] = [];
  const unknown: PickedDish[] = [];
  const gone: PickedDish[] = [];
  let making = 0;
  for (const [key, pick] of Object.entries(picks)) {
    const servings = clampServings(pick.servings);
    making += servings;
    const recipe = index.recipes.get(key);
    if (recipe) {
      const needs = recipeNeeds(recipe, servings, index);
      rows.push({
        key,
        name: recipe.name,
        servings,
        state: "ready",
        ...(recipe.icon ? { icon: recipe.icon } : {}),
        href: recipe.href,
        needs,
      });
      for (const each of needs) {
        const found = lines.get(each.id);
        if (found) {
          found.need += each.need;
          found.left += each.need;
          continue;
        }
        lines.set(each.id, { ...each, have: 0, left: each.need });
      }
      continue;
    }
    const dish = index.unrecorded.get(key);
    if (dish || index.siteKeys?.has(key)) {
      const name = dish?.name ?? pick.name;
      unknown.push({ key, name });
      rows.push({
        key,
        name,
        servings,
        state: dish ? "unknown" : "unknownMaterials",
        ...(dish?.href ? { href: dish.href } : {}),
      });
      continue;
    }
    gone.push({ key, name: pick.name });
    rows.push({ key, name: pick.name, servings, state: "gone" });
  }
  return { lines: [...lines.values()], rows, picked: rows.length, making, unknown, gone };
}

export interface OverlapNote {
  line: string;
  toward: string;
}

export interface Overlaps {
  notes: Map<string, OverlapNote>;
  any: boolean;
}

export function overlaps(lines: readonly CookLine[], ingredients: readonly FinderIngredient[]): Overlaps {
  const candidates = lines.filter((line) => line.kind !== "wide");
  const info = new Map(ingredients.map((item) => [item.key, item]));
  const needs = candidates.map((line) => ({ options: line.options, qty: 1, accepts: line.accepts }));
  const size = new Array<number>(candidates.length).fill(0);
  const shared = new Map<number, number>();
  const count = candidates.length;
  for (const item of ingredients) {
    if (item.key.startsWith("name:")) continue;
    const taking: number[] = [];
    for (let at = 0; at < count; at += 1) {
      if (covers(needs[at], item.key, info)) taking.push(at);
    }
    for (const at of taking) size[at] += 1;
    for (let a = 0; a < taking.length; a += 1) {
      for (let b = a + 1; b < taking.length; b += 1) {
        const pair = taking[a] * count + taking[b];
        shared.set(pair, (shared.get(pair) ?? 0) + 1);
      }
    }
  }
  const notes = new Map<string, OverlapNote>();
  const best = new Map<number, number>();
  let any = false;
  for (const [pair, together] of shared) {
    const a = Math.floor(pair / count);
    const b = pair % count;
    any = true;
    for (const [narrow, wide] of [
      [a, b],
      [b, a],
    ]) {
      if (together !== size[narrow] || size[narrow] >= size[wide]) continue;
      const same = candidates[narrow].names.join("|") === candidates[wide].names.join("|");
      if (same) continue;
      const current = best.get(narrow);
      if (current === undefined || size[wide] < size[current]) best.set(narrow, wide);
    }
  }
  for (const [narrow, wide] of best) {
    notes.set(candidates[narrow].id, { line: candidates[narrow].id, toward: candidates[wide].id });
  }
  return { notes, any };
}

export interface Subtracted {
  lines: CookLine[];
  used: number;
}

export function subtractHeld(
  lines: readonly CookLine[],
  held: Readonly<Record<string, number>>,
  info: HeldGroups,
): Subtracted {
  const { short, used } = shareHeld(
    lines.map((line) => ({ options: line.options, qty: line.need, accepts: line.accepts })),
    held,
    info,
  );
  return {
    lines: lines.map((line, at) => ({ ...line, have: line.need - short[at], left: short[at] })),
    used,
  };
}

export type KindLines = Record<LineKind, CookLine[]>;

export interface CookSectionLines {
  section: CookSection;
  toGet: KindLines;
  covered: CookLine[];
}

export interface CookList {
  sections: CookSectionLines[];
  rows: CookRecipeRow[];
  picked: number;
  making: number;
  things: number;
  used: number;
  unknown: PickedDish[];
  gone: PickedDish[];
  overlaps: Overlaps;
  lineById: ReadonlyMap<string, CookLine>;
}

function byAmount(a: CookLine, b: CookLine): number {
  return b.need - a.need || (a.names[0] ?? "").localeCompare(b.names[0] ?? "");
}

export interface CookListInput {
  picks: CookPicks;
  finder: CookFinder;
  held: Readonly<Record<string, number>>;
  siteKeys?: ReadonlySet<string>;
}

export function buildCookList(input: CookListInput): CookList {
  const index = cookIndex(input.finder, input.siteKeys);
  const total = totalNeeds(input.picks, index);
  const note = overlaps(total.lines, input.finder.ingredients);
  const subtracted = subtractHeld(total.lines, input.held, index.ingredients);
  const sorted = [...subtracted.lines].sort(byAmount);
  const sections: CookSectionLines[] = [];
  for (const section of COOK_SECTIONS) {
    const inSection = sorted.filter((line) => line.section === section);
    if (inSection.length === 0) continue;
    const toGet: KindLines = { exact: [], any: [], either: [], wide: [] };
    const covered: CookLine[] = [];
    for (const line of inSection) {
      if (line.left > 0) toGet[line.kind].push(line);
      else covered.push(line);
    }
    sections.push({ section, toGet, covered });
  }
  return {
    sections,
    rows: [...total.rows].sort((a, b) => a.name.localeCompare(b.name)),
    picked: total.picked,
    making: total.making,
    things: subtracted.lines.reduce((sum, line) => sum + line.left, 0),
    used: subtracted.used,
    unknown: total.unknown,
    gone: total.gone,
    overlaps: note,
    lineById: new Map(sorted.map((line) => [line.id, line])),
  };
}

export function unknownNames(list: CookList): string {
  return list.unknown.map((each) => each.name).join(", ");
}

export function countedRecipes(list: CookList): number {
  return list.picked - list.unknown.length - list.gone.length;
}

export interface CopyLabels {
  title: string;
  stillToGet: string;
  covered: string;
  recipes: string;
  notCounted: (names: string, count: number) => string;
  lineName: (line: CookLine) => string;
}

export function asText(list: CookList, labels: CopyLabels): string {
  const out = [labels.title];
  const toGet = list.sections.flatMap((each) => LINE_KINDS.flatMap((kind) => each.toGet[kind]));
  const covered = list.sections.flatMap((each) => each.covered);
  if (toGet.length > 0) {
    out.push(labels.stillToGet, ...toGet.map((line) => `${labels.lineName(line)} x${line.left}`));
  }
  if (list.unknown.length > 0) out.push(labels.notCounted(unknownNames(list), list.unknown.length));
  if (covered.length > 0) {
    out.push(labels.covered, ...covered.map((line) => `${labels.lineName(line)} x${line.need}`));
  }
  const rows = list.rows.filter((row) => row.state !== "gone");
  if (rows.length > 0) out.push(labels.recipes, ...rows.map((row) => `${row.name} x${row.servings}`));
  return out.join("\n");
}
