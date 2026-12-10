import type { Locale } from "@/i18n/locales";
import { localize } from "@/lib/localize";
import type { Critter, Entity, IngredientClass, Localized } from "@/types/game-data";

export interface ClassGroup {
  key: string;
  name: Localized | undefined;
  creatures: Critter[];
}

export function creatureClassName(entity: Entity, locale: Locale): string | null {
  if (entity.kind !== "critter" || !entity.creatureClass) return null;
  return localize(entity.creatureClass, locale) || null;
}

export function ingredientClasses(entity: Entity): IngredientClass[] {
  if (entity.kind === "critter") {
    return entity.classKey && entity.creatureClass
      ? [{ key: entity.classKey, name: entity.creatureClass }]
      : [];
  }
  if (entity.kind === "crop" || entity.kind === "forage" || entity.kind === "item") {
    return entity.countsAs ?? [];
  }
  return [];
}

export function typeWithClass(entity: Entity, typeLabel: string, locale: Locale): string {
  const name = creatureClassName(entity, locale);
  if (!name || entity.kind !== "critter") return typeLabel;
  return entity.category === "fish" ? name : `${typeLabel} · ${name}`;
}

export function classHref(classKey: string): string {
  return `/gallery?class=${encodeURIComponent(classKey)}`;
}

export function groupByClass(entities: readonly Entity[]): ClassGroup[] {
  const groups = new Map<string, ClassGroup>();
  for (const entity of entities) {
    if (entity.kind !== "critter") continue;
    const key = entity.classKey ?? "";
    const group = groups.get(key) ?? { key, name: entity.creatureClass, creatures: [] };
    group.creatures.push(entity);
    groups.set(key, group);
  }
  return [...groups.values()];
}
