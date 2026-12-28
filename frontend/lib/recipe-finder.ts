import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { extraCreatureClasses } from "@/lib/ingredient-classes";
import { ingredientClasses } from "@/lib/creature-class";
import { groupArt, ingredientPicture, type PartArt } from "@/lib/ingredient-art";
import { gradeOfGroups, gradeOfName, gradeOfNeed, type FinderGrade } from "@/lib/finder-grade";
import { ingredientGroups } from "@/lib/item-finder";
import { localize } from "@/lib/localize";
import { dishPrices, shortKey, type PriceRange } from "@/lib/profit";
import { isProduceMeatNeed, slotClassKeys } from "@/lib/produce-meat";
import { normalizeQuery } from "@/lib/search-index";
import type { Entity, EntityKind, ExtraDetail, Localized, Recipe } from "@/types/game-data";

export const RECIPE_MODES = ["cooking", "crafting"] as const;
export type RecipeMode = (typeof RECIPE_MODES)[number];

export const RECIPE_SORTS = ["match", "price", "strength", "name"] as const;
export type RecipeSort = (typeof RECIPE_SORTS)[number];

export const MAX_HELD_QTY = 99;
export const MAX_HELD_KINDS = 400;
export const COOKING_TABLE = "cooking";

const INGREDIENTS = "ingredients";
const COOKED_IN = "cooked in";
const DISHES_SECTION = "dishes";
const NAMED_KINDS: EntityKind[] = ["crop", "forage", "critter"];
const GRADE_IN_NAME = /\(\s*(rare|stellar)\s*\)/i;
const GRADE_VALUE = { rare: 2, stellar: 3 } as const;
const CLASS_KEY = "class:";

export interface FinderIngredient {
  key: string;
  name: string;
  modes?: RecipeMode[];
  kind?: EntityKind;
  category?: string;
  icon?: string;
  groups?: string[];
  grade?: FinderGrade;
  art?: PartArt;
}

export const INGREDIENT_SECTIONS = [
  "fish",
  "seafood",
  "grains",
  "fruitFlowers",
  "vegetables",
  "dairy",
  "eggs",
  "meat",
  "bugs",
  "other",
] as const;
export type IngredientSection = (typeof INGREDIENT_SECTIONS)[number];

const SECTION_BY_CATEGORY: Record<string, IngredientSection> = {
  fish: "fish",
  critter: "seafood",
  bug: "bugs",
};

const SECTION_BY_GROUP: [string, IngredientSection][] = [
  [`${CLASS_KEY}grain`, "grains"],
  [`${CLASS_KEY}fruit`, "fruitFlowers"],
  [`${CLASS_KEY}flower`, "fruitFlowers"],
  [`${CLASS_KEY}vegetable`, "vegetables"],
  [`${CLASS_KEY}milk`, "dairy"],
  [`${CLASS_KEY}egg`, "eggs"],
  [`${CLASS_KEY}meat`, "meat"],
];

const ECHO_LIMIT = 40;

export function echoQuery(query: string): string {
  const text = query.trim();
  const points = Array.from(text);
  return points.length > ECHO_LIMIT ? `${points.slice(0, ECHO_LIMIT).join("")}\u2026` : text;
}

export function ingredientSection(item: Pick<FinderIngredient, "category" | "groups">): IngredientSection {
  const byCategory =
    item.category && Object.hasOwn(SECTION_BY_CATEGORY, item.category)
      ? SECTION_BY_CATEGORY[item.category]
      : undefined;
  if (byCategory) return byCategory;
  const groups = item.groups ?? [];
  return SECTION_BY_GROUP.find(([group]) => groups.includes(group))?.[1] ?? "other";
}

export interface IngredientSectionList<T> {
  section: IngredientSection;
  items: T[];
}

export function sectionIngredients<T extends Pick<FinderIngredient, "category" | "groups">>(
  items: readonly T[],
): IngredientSectionList<T>[] {
  const buckets = new Map<IngredientSection, T[]>();
  for (const item of items) {
    const section = ingredientSection(item);
    buckets.set(section, [...(buckets.get(section) ?? []), item]);
  }
  return INGREDIENT_SECTIONS.flatMap((section) => {
    const found = buckets.get(section);
    return found ? [{ section, items: found }] : [];
  });
}

export function inMode(item: Pick<FinderIngredient, "modes">, mode: RecipeMode): boolean {
  return item.modes ? item.modes.includes(mode) : mode === "cooking";
}

export interface RecipeNeed {
  options: string[];
  qty: number;
  accepts?: string[];
}

export interface FinderRecipe {
  key: string;
  name: string;
  mode: RecipeMode;
  href: string;
  kind: EntityKind;
  icon?: string;
  needs: RecipeNeed[];
  chef?: number;
  strength?: number;
  price?: number;
  priceRange?: PriceRange;
}

export interface UnrecordedDish {
  key: string;
  name: string;
  href: string;
  chef?: number;
}

export interface RecipeFinderData {
  recipes: FinderRecipe[];
  ingredients: FinderIngredient[];
  unrecorded?: UnrecordedDish[];
}

export interface RecipeFinderIndex extends RecipeFinderData {
  unrecorded: UnrecordedDish[];
}

export interface FinderState {
  held: Record<string, number>;
  mode: RecipeMode;
  chef: number | null;
  sort: RecipeSort;
}

export const EMPTY_FINDER: FinderState = {
  held: {},
  mode: "cooking",
  chef: null,
  sort: "match",
};

export interface MissingNeed {
  need: RecipeNeed;
  short: number;
}

export interface RecipeMatch {
  recipe: FinderRecipe;
  met: number;
  missing: MissingNeed[];
}

export interface FinderResults {
  ready: RecipeMatch[];
  almost: RecipeMatch[];
}

function classPlain(name: string): string {
  return normalizeQuery(name).replace(/\s*\(\s*(rare|stellar)\s*\)\s*$/, "").replace(/s$/, "");
}

function classKey(plain: string, grade?: number): string {
  return `${CLASS_KEY}${plain}${grade ? `#${grade}` : ""}`;
}

function entityClasses(entity: Entity): string[] {
  const names: string[] = [];
  if (entity.kind === "critter") {
    const own = normalizeQuery(entity.creatureClass?.eng ?? "");
    if (own) names.push(own);
    names.push(...extraCreatureClasses(own));
  } else {
    for (const each of ingredientClasses(entity)) names.push(each.name.eng ?? "");
  }
  return [...new Set(names.map(classPlain).filter(Boolean))];
}

function entityGrade(entity: Entity): number | undefined {
  const grade = entity.kind === "critter" ? entity.rarity?.value : "cookingGrade" in entity ? entity.cookingGrade : undefined;
  return grade === 2 || grade === 3 ? grade : undefined;
}

export function entityGroups(entity: Entity): string[] {
  const grade = entityGrade(entity);
  return entityClasses(entity).flatMap((plain) => [classKey(plain), ...(grade ? [classKey(plain, grade)] : [])]);
}

function extraValue(extra: readonly ExtraDetail[] | undefined, label: string): Localized | undefined {
  return extra?.find((row) => (row.label.eng ?? "").trim().toLowerCase() === label)?.value;
}

function cellItems(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function known(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

interface DishFacts {
  chef?: number;
  strength?: number;
}

export function dishFacts(cooking: DataTable | null | undefined): Map<string, DishFacts> {
  const facts = new Map<string, DishFacts>();
  const section = cooking?.sections.find((each) => each.id === DISHES_SECTION);
  for (const row of section?.rows ?? []) {
    const chef = known(row.chef);
    const strength = known(row.strength);
    for (const dish of cellItems(row.dish)) {
      if (!dish.ref || facts.has(dish.ref)) continue;
      facts.set(dish.ref, {
        ...(chef === undefined ? {} : { chef }),
        ...(strength === undefined ? {} : { strength }),
      });
    }
  }
  return facts;
}

export interface RecipeFinderInput {
  recipes: readonly Recipe[];
  entities: readonly Entity[];
  cooking: DataTable | null | undefined;
  locale: Locale;
}

export function buildRecipeFinder(input: RecipeFinderInput): RecipeFinderIndex {
  const { locale } = input;
  const byId = new Map(input.entities.map((entity) => [entity.id, entity]));
  const named = new Map<string, Entity>();
  for (const entity of input.entities) {
    const plain = normalizeQuery(entity.name.eng ?? "");
    if (plain && NAMED_KINDS.includes(entity.kind) && !named.has(plain)) named.set(plain, entity);
  }
  const prices = dishPrices(input.cooking);
  const facts = dishFacts(input.cooking);
  const groupPictures = groupArt(input.entities);
  const ingredients = new Map<string, FinderIngredient>();
  const uses = new Map<string, number>();
  const groupCache = new Map<string, string[]>();
  const groupsOf = (entity: Entity) => {
    const cached = groupCache.get(entity.id);
    if (cached) return cached;
    const groups = entityGroups(entity);
    groupCache.set(entity.id, groups);
    return groups;
  };

  const describe = (entity: Entity): Omit<FinderIngredient, "key"> => {
    const groups = groupsOf(entity);
    const grade = gradeOfGroups(groups);
    return {
      name: localize(entity.name, locale),
      kind: entity.kind,
      ...("category" in entity && entity.category ? { category: entity.category } : {}),
      ...(entity.icon ? { icon: entity.icon } : {}),
      ...(groups.length > 0 ? { groups } : {}),
      ...(grade ? { grade } : {}),
    };
  };
  const count = (key: string, mode: RecipeMode, fresh: () => Omit<FinderIngredient, "key">) => {
    const held: FinderIngredient = ingredients.get(key) ?? { key, ...fresh(), modes: [] };
    held.modes = [...new Set([...(held.modes ?? ["cooking" as const]), mode])];
    uses.set(key, (uses.get(key) ?? 0) + 1);
    ingredients.set(key, held);
    return key;
  };
  const countEntity = (entity: Entity, mode: RecipeMode) => count(entity.id, mode, () => describe(entity));
  const countMember = (entity: Entity) => {
    const held = ingredients.get(entity.id);
    if (!held) ingredients.set(entity.id, { key: entity.id, ...describe(entity) });
    else if (held.modes && !held.modes.includes("cooking")) held.modes = [...held.modes, "cooking"];
    uses.set(entity.id, (uses.get(entity.id) ?? 0) + 1);
  };
  const countPlain = (english: string, shown: string, mode: RecipeMode) => {
    const plain = normalizeQuery(english);
    const entity = named.get(plain);
    if (entity) return countEntity(entity, mode);
    const grade = gradeOfName(english);
    return count(`name:${plain}`, mode, () => {
      const art = ingredientPicture(english, named, groupPictures);
      return {
        name: shown,
        ...(art?.icon ? { icon: art.icon } : {}),
        ...(grade ? { grade } : {}),
        ...(art ? { art } : {}),
      };
    });
  };

  const members = new Map<string, Entity[]>();
  for (const entity of input.entities) {
    if (!NAMED_KINDS.includes(entity.kind)) continue;
    for (const key of groupsOf(entity)) members.set(key, [...(members.get(key) ?? []), entity]);
  }

  const recipes: FinderRecipe[] = [];
  const unrecorded: UnrecordedDish[] = [];
  for (const recipe of input.recipes) {
    const made = recipe.output ? byId.get(recipe.output.id) : undefined;
    const shown = made ?? recipe;
    const icon = shown.icon ?? recipe.icon;
    const described = {
      key: shortKey(recipe.id),
      name: localize(shown.name, locale),
      href: entityHref(recipe),
      kind: shown.kind,
      ...(icon ? { icon } : {}),
    };
    if (recipe.materials.length > 0) {
      const totals = new Map<string, number>();
      let complete = true;
      for (const material of recipe.materials) {
        const entity = byId.get(material.item.id);
        if (!entity || !(material.qty > 0)) {
          complete = false;
          break;
        }
        totals.set(entity.id, (totals.get(entity.id) ?? 0) + material.qty);
      }
      if (!complete) continue;
      for (const id of totals.keys()) countEntity(byId.get(id)!, "crafting");
      const price = made && "sellPrice" in made ? known(made.sellPrice?.value) : undefined;
      recipes.push({
        ...described,
        mode: "crafting",
        needs: [...totals].map(([key, qty]) => ({ options: [key], qty })),
        ...(price === undefined ? {} : { price }),
      });
      continue;
    }
    const listed = extraValue(recipe.extra, INGREDIENTS);
    const english = ingredientGroups(listed?.eng ?? "");
    if (english.length === 0) {
      if ((recipe.extra?.length ?? 0) > 0) {
        const chef = facts.get(recipe.id)?.chef;
        unrecorded.push({
          key: described.key,
          name: described.name,
          href: described.href,
          ...(chef === undefined ? {} : { chef }),
        });
      }
      continue;
    }
    const cookware = extraValue(recipe.extra, COOKED_IN)?.eng?.split(" · ")[0].trim();
    const local = ingredientGroups(localize(listed, locale));
    const aligned =
      local.length === english.length &&
      local.every((group, at) => group.length === english[at].length);
    const needs = new Map<string, RecipeNeed>();
    english.forEach((group, at) => {
      const options = [
        ...new Set(
          group.map((name, option) => countPlain(name, aligned ? local[at][option] : name, "cooking")),
        ),
      ].sort();
      const id = options.join("|");
      const need = needs.get(id);
      if (need) {
        need.qty += 1;
        return;
      }
      const classes = [
        ...new Set(
          [
            ...group.map((name) => {
              const grade = GRADE_IN_NAME.exec(name)?.[1].toLowerCase() as keyof typeof GRADE_VALUE | undefined;
              return classKey(classPlain(name), grade ? GRADE_VALUE[grade] : undefined);
            }),
            ...slotClassKeys(group, cookware),
          ].filter((each) => members.has(each)),
        ),
      ];
      for (const key of classes) for (const entity of members.get(key) ?? []) countMember(entity);
      needs.set(id, { options, qty: 1, ...(classes.length > 0 ? { accepts: [...options, ...classes] } : {}) });
    });
    const price = prices.get(recipe.id);
    recipes.push({
      ...described,
      mode: "cooking",
      needs: [...needs.values()],
      ...facts.get(recipe.id),
      ...(price === undefined
        ? {}
        : price.fixed
          ? { price: price.low }
          : { priceRange: { low: price.low, ...(price.high === undefined ? {} : { high: price.high }) } }),
    });
  }

  return {
    recipes,
    unrecorded,
    ingredients: [...ingredients.values()].sort(
      (a, b) => (uses.get(b.key) ?? 0) - (uses.get(a.key) ?? 0) || a.name.localeCompare(b.name),
    ),
  };
}

export function chefLevels(recipes: readonly FinderRecipe[]): number[] {
  const levels = new Set<number>();
  for (const recipe of recipes) if (recipe.chef !== undefined) levels.add(recipe.chef);
  return [...levels].sort((a, b) => a - b);
}

function heldQty(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(MAX_HELD_QTY, Math.max(0, Math.floor(value)));
}

export function parseFinderState(raw: string | null): FinderState {
  if (!raw) return EMPTY_FINDER;
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof FinderState, unknown>> | null;
    if (!data || typeof data !== "object") return EMPTY_FINDER;
    const held: Record<string, number> = {};
    if (Array.isArray(data.held)) {
      for (const key of data.held.slice(0, MAX_HELD_KINDS)) {
        if (typeof key === "string" && key) held[key] = 1;
      }
    } else if (data.held && typeof data.held === "object") {
      for (const [key, value] of Object.entries(data.held).slice(0, MAX_HELD_KINDS)) {
        const qty = heldQty(value);
        if (qty > 0) held[key] = qty;
      }
    }
    const chef = heldQty(data.chef);
    return {
      held,
      mode: RECIPE_MODES.find((mode) => mode === data.mode) ?? EMPTY_FINDER.mode,
      chef: chef > 0 ? chef : null,
      sort: RECIPE_SORTS.find((sort) => sort === data.sort) ?? EMPTY_FINDER.sort,
    };
  } catch {
    return EMPTY_FINDER;
  }
}

export function toggleHeld(held: Readonly<Record<string, number>>, key: string): Record<string, number> {
  const next = { ...held };
  if (next[key]) delete next[key];
  else if (Object.keys(next).length < MAX_HELD_KINDS) next[key] = 1;
  return next;
}

export function addHeld(held: Readonly<Record<string, number>>, key: string): Record<string, number> {
  if (key in held || Object.keys(held).length >= MAX_HELD_KINDS) return { ...held };
  return { ...held, [key]: 1 };
}

export function typedAmount(text: string, max: number): { text: string; amount: number | null } {
  const digits = text.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return { text: "", amount: null };
  const amount = Math.min(max, Number(digits));
  return { text: String(amount), amount: amount >= 1 ? amount : null };
}

export function setHeldQty(
  held: Readonly<Record<string, number>>,
  key: string,
  qty: number,
): Record<string, number> {
  return key in held ? { ...held, [key]: Math.max(1, heldQty(qty)) } : { ...held };
}

export type HeldGroups = ReadonlyMap<string, { groups?: readonly string[] }>;

const WIDER_CLASSES: Record<string, string[]> = {
  shrimp: ["seafood"],
  lobster: ["seafood"],
  crab: ["seafood"],
  shellfish: ["seafood"],
  "sea urchin": ["seafood"],
  "freshwater fish": ["fish"],
  "saltwater fish": ["fish"],
};
const NAMED_CLASS = /^(name:|class:)(.+?)(?:\s*\((rare|stellar)\)|#([23]))?$/;

export function widerKeys(key: string): string[] {
  const found = NAMED_CLASS.exec(key);
  if (!found) return [];
  const wider = WIDER_CLASSES[classPlain(found[2])];
  if (!wider) return [];
  const grade = found[3] ? GRADE_VALUE[found[3] as keyof typeof GRADE_VALUE] : found[4] ? Number(found[4]) : undefined;
  const label = found[3] ?? (grade === 2 ? "rare" : grade === 3 ? "stellar" : undefined);
  return wider.flatMap((name) => [
    classKey(name),
    `name:${name}`,
    ...(grade ? [classKey(name, grade), `name:${name} (${label})`] : []),
  ]);
}

export function covers(need: RecipeNeed, key: string, groups: HeldGroups | undefined): boolean {
  const accepts = need.accepts ?? need.options;
  return (
    accepts.includes(key) ||
    (groups?.get(key)?.groups ?? []).some((group) => accepts.includes(group)) ||
    widerKeys(key).some((wider) => accepts.includes(wider))
  );
}

export function heldIsUsed(
  recipes: readonly FinderRecipe[],
  held: Readonly<Record<string, number>>,
  mode: RecipeMode,
  groups?: HeldGroups,
): boolean {
  const keys = Object.keys(held).filter((key) => held[key] > 0);
  return recipes.some(
    (recipe) => recipe.mode === mode && recipe.needs.some((need) => keys.some((key) => covers(need, key, groups))),
  );
}

const sizesOf = new WeakMap<HeldGroups, ReadonlyMap<string, number>>();

export function classSizes(groups: HeldGroups): ReadonlyMap<string, number> {
  const cached = sizesOf.get(groups);
  if (cached) return cached;
  const sizes = new Map<string, number>();
  for (const item of groups.values()) {
    for (const group of item.groups ?? []) sizes.set(group, (sizes.get(group) ?? 0) + 1);
  }
  sizesOf.set(groups, sizes);
  return sizes;
}

const TIER = { exact: 0, graded: 1, group: 2, gradedWide: 3, wide: 4 } as const;

interface NeedReach {
  tier: number;
  size: number;
}

export function needReach(need: RecipeNeed, groups: HeldGroups | undefined): NeedReach {
  const graded = gradeOfNeed(need) !== undefined;
  const sizes = groups ? classSizes(groups) : undefined;
  const classes = (need.accepts ?? []).filter((key) => key.startsWith(CLASS_KEY));
  const size = classes.reduce((sum, key) => sum + (sizes?.get(key) ?? 0), 0);
  if (isProduceMeatNeed(need)) return { tier: graded ? TIER.gradedWide : TIER.wide, size };
  const single = need.options.length === 1;
  const named = need.options[0]?.startsWith("name:");
  if (single && (classes.length === 0 || (!named && size <= 1))) return { tier: TIER.exact, size: 1 };
  return { tier: graded ? TIER.graded : TIER.group, size: Math.max(size, need.options.length) };
}

export interface HeldShare {
  short: number[];
  used: number;
}

export function shareHeld(
  needs: readonly RecipeNeed[],
  held: Readonly<Record<string, number>>,
  groups?: HeldGroups,
): HeldShare {
  const keys = Object.keys(held).filter((key) => held[key] > 0);
  const free = keys.map((key) => held[key]);
  const fits = needs.map((need) => keys.flatMap((key, at) => (covers(need, key, groups) ? [at] : [])));
  const given = keys.map(() => new Map<number, number>());
  const spent = keys.map(() => false);
  const reach = needs.map((need) => needReach(need, groups));
  const order = needs
    .map((_, at) => at)
    .sort((a, b) => reach[a].tier - reach[b].tier || reach[a].size - reach[b].size || a - b);

  const give = (item: number, need: number, amount: number) => {
    const now = (given[item].get(need) ?? 0) + amount;
    if (now > 0) given[item].set(need, now);
    else given[item].delete(need);
  };

  const swapIn = (need: number, wanted: number): number => {
    const takenBy = new Map<number, number>();
    const freedFrom = new Map<number, number>([[need, -1]]);
    const queue = [need];
    let found = -1;
    for (let at = 0; at < queue.length && found < 0; at += 1) {
      for (const item of fits[queue[at]]) {
        if (spent[item] || takenBy.has(item)) continue;
        takenBy.set(item, queue[at]);
        if (free[item] > 0) {
          found = item;
          break;
        }
        for (const owner of given[item].keys()) {
          if (freedFrom.has(owner)) continue;
          freedFrom.set(owner, item);
          queue.push(owner);
        }
      }
    }
    if (found < 0) {
      for (const item of takenBy.keys()) spent[item] = true;
      return 0;
    }
    const steps: { item: number; to: number; back: number }[] = [];
    let amount = Math.min(wanted, free[found]);
    for (let item = found; item >= 0; ) {
      const to = takenBy.get(item)!;
      const back = freedFrom.get(to)!;
      if (back >= 0) amount = Math.min(amount, given[back].get(to)!);
      steps.push({ item, to, back });
      item = back;
    }
    free[found] -= amount;
    for (const { item, to, back } of steps) {
      give(item, to, amount);
      if (back >= 0) give(back, to, -amount);
    }
    return amount;
  };

  const short = needs.map((need) => need.qty);
  for (const need of order) {
    for (const item of fits[need]) {
      const amount = Math.min(short[need], free[item]);
      if (amount <= 0) continue;
      free[item] -= amount;
      give(item, need, amount);
      short[need] -= amount;
    }
    while (short[need] > 0) {
      const amount = swapIn(need, short[need]);
      if (amount === 0) break;
      short[need] -= amount;
    }
  }
  return { short, used: new Set(fits.flat()).size };
}

export function matchRecipe(
  recipe: FinderRecipe,
  held: Readonly<Record<string, number>>,
  groups?: HeldGroups,
): RecipeMatch {
  const missing: MissingNeed[] = [];
  shareHeld(recipe.needs, held, groups).short.forEach((short, at) => {
    if (short > 0) missing.push({ need: recipe.needs[at], short });
  });
  return { recipe, met: recipe.needs.length - missing.length, missing };
}

export interface FinderQuery {
  mode: RecipeMode;
  held: Readonly<Record<string, number>>;
  chef: number | null;
  sort: RecipeSort;
  groups?: HeldGroups;
}

function sortValue(recipe: FinderRecipe, sort: RecipeSort): number {
  const value =
    sort === "price" ? (recipe.price ?? recipe.priceRange?.low) : sort === "strength" ? recipe.strength : undefined;
  return value ?? -1;
}

export function findRecipes(recipes: readonly FinderRecipe[], query: FinderQuery): FinderResults {
  const ready: RecipeMatch[] = [];
  const almost: RecipeMatch[] = [];
  for (const recipe of recipes) {
    if (recipe.mode !== query.mode) continue;
    if (query.mode === "cooking" && query.chef !== null && (recipe.chef ?? 0) > query.chef) continue;
    const match = matchRecipe(recipe, query.held, query.groups);
    if (match.missing.length === 0) ready.push(match);
    else {
      const units = recipe.needs.reduce((sum, need) => sum + need.qty, 0);
      const short = match.missing.reduce((sum, each) => sum + each.short, 0);
      if (short === 1 && units > 1) almost.push(match);
    }
  }
  const order = (a: RecipeMatch, b: RecipeMatch) =>
    (query.sort === "name" ? 0 : sortValue(b.recipe, query.sort) - sortValue(a.recipe, query.sort)) ||
    (query.sort === "match" ? b.met - a.met : 0) ||
    a.recipe.name.localeCompare(b.recipe.name);
  return { ready: ready.sort(order), almost: almost.sort(order) };
}
