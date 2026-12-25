import type { Locale } from "@/i18n/locales";
import { buildLevelDishes } from "@/lib/chef-levels";
import { classHref, ingredientClasses } from "@/lib/creature-class";
import { entityHref } from "@/lib/entity-links";
import { plainClass, type PartArt } from "@/lib/ingredient-art";
import { localize } from "@/lib/localize";
import { normalizeQuery } from "@/lib/search-index";
import { shortKey } from "@/lib/profit";
import type { Entity, ExtraDetail, Localized, Recipe } from "@/types/game-data";

const GROUP_KEY = "name:";
const TRAILING_GRADE = /\s*[(（][^()（）]*[)）]\s*$/u;
const SECRET_LABEL = "recipe";
const OBTAINED_LABEL = "obtained from";
const SOURCE_KINDS = new Set(["crop", "forage", "critter"]);

export interface ListedPart {
  label: string;
  facet: string;
  href?: string;
  art?: PartArt;
}

export interface ListedNeed {
  qty: number;
  parts: ListedPart[];
}

export interface DishSource {
  level: number | null;
  secret: string | null;
  obtained: string | null;
}

export interface DishListing {
  needs: ListedNeed[];
  source: DishSource;
}

export interface DishListingInput {
  recipes: readonly Recipe[];
  entities: readonly Entity[];
  locale: Locale;
}

export function slugify(text: string): string {
  return normalizeQuery(text)
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

export function partLabel(label: string): string {
  return label.replace(TRAILING_GRADE, "").trim();
}

export function extraText(extra: readonly ExtraDetail[] | undefined, label: string, locale: Locale): string | null {
  const row = extra?.find((each) => normalizeQuery(each.label.eng ?? "") === label);
  const value: Localized | undefined = row?.value;
  return (value && localize(value, locale)) || null;
}

function classKeys(entities: readonly Entity[]): Map<string, string> {
  const keys = new Map<string, string>();
  for (const entity of entities) {
    for (const each of ingredientClasses(entity)) {
      const name = plainClass(each.name.eng ?? "");
      if (name && !keys.has(name)) keys.set(name, each.key);
    }
  }
  return keys;
}

export function dishSource(recipe: Recipe, level: number | null, locale: Locale): DishSource {
  return {
    level,
    secret: extraText(recipe.extra, SECRET_LABEL, locale),
    obtained: extraText(recipe.extra, OBTAINED_LABEL, locale),
  };
}

export function buildDishListing(input: DishListingInput): Map<string, DishListing> {
  const { locale } = input;
  const sources = input.entities.filter((entity) => SOURCE_KINDS.has(entity.kind));
  const byId = new Map(sources.map((entity) => [entity.id, entity]));
  const keys = classKeys(sources);
  const byKey = new Map(input.recipes.map((recipe) => [shortKey(recipe.id), recipe]));
  const listing = new Map<string, DishListing>();
  for (const dish of buildLevelDishes({ ...input, entities: sources, cooking: null })) {
    const recipe = byKey.get(dish.key);
    if (!recipe) continue;
    const needs = dish.needs.map((need) => ({
      qty: need.qty,
      parts: need.parts.map((part): ListedPart => {
        const entity = byId.get(part.key);
        if (entity) {
          return {
            label: part.name,
            facet: entity.slug,
            href: entityHref(entity),
            ...(part.art ? { art: part.art } : {}),
          };
        }
        const plain = part.key.startsWith(GROUP_KEY) ? plainClass(part.key.slice(GROUP_KEY.length)) : part.key;
        const key = keys.get(plain);
        return {
          label: part.name,
          facet: slugify(plain),
          ...(key ? { href: classHref(key) } : {}),
          ...(part.art ? { art: part.art } : {}),
        };
      }),
    }));
    listing.set(recipe.id, { needs, source: dishSource(recipe, dish.level, locale) });
  }
  return listing;
}
