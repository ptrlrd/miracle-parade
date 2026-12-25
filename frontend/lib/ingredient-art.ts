import { extraCreatureClasses } from "@/lib/ingredient-classes";
import { produceMeatKeys } from "@/lib/produce-meat";
import { normalizeQuery } from "@/lib/search-index";
import type { Entity, EntityKind } from "@/types/game-data";

const GRADE = /\s*\(\s*(rare|stellar)\s*\)\s*$/;
const ODD_GRADES = /^(plump|stunted) /;
const CLASS_NAME = /^class:(.+?)(?:#[23])?$/;

export interface PartArt {
  id: string;
  kind: EntityKind;
  icon?: string;
  category?: string;
}

export function plainClass(name: string): string {
  return normalizeQuery(name).replace(GRADE, "").replace(/s$/, "");
}

export function artOf(entity: Entity): PartArt {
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
    return [name, ...extraCreatureClasses(name)];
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

export function ingredientPicture(
  english: string,
  named: ReadonlyMap<string, Entity>,
  groups: ReadonlyMap<string, PartArt>,
): PartArt | undefined {
  const base = named.get(normalizeQuery(english).replace(GRADE, ""));
  if (base?.icon) return artOf(base);
  const group = groups.get(plainClass(english));
  if (group) return group;
  for (const key of produceMeatKeys(english)) {
    const member = groups.get(plainClass(CLASS_NAME.exec(key)?.[1] ?? ""));
    if (member) return member;
  }
  return undefined;
}
