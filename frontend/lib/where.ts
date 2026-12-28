import { backendGet, backendUrl } from "@/lib/backend";
import type { EntityKind, EntityRef, Localized } from "@/types/game-data";

export interface WhereRef extends EntityRef {
  kind: EntityKind;
  slug: string;
}

export interface NamedRef {
  ref: WhereRef | null;
  name: Localized;
}

export interface WherePlace extends NamedRef {
  zone: { id: string; title: Localized };
  unlock: Localized | null;
  mapPath: string;
}

export type WhereStatus = "islets" | "planet" | "islets-unnamed" | "unknown";

export interface Whereabouts {
  places: WherePlace[];
  planets: NamedRef[];
  status: WhereStatus;
}

export interface WhereDrop extends NamedRef {
  chance: number | null;
}

export interface WhereSource extends WhereDrop, Whereabouts {
  method: "chop" | "mine";
  times: number | null;
}

export interface Where extends Whereabouts {
  droppedBy: WhereSource[];
  drops: WhereDrop[];
  mapPath: string | null;
}

export type WhereRole = "wood" | "tree" | "ore";

export const NAMED_TREES = 3;

export async function getWhere(ref: EntityRef): Promise<Where | null> {
  if (!backendUrl()) return null;
  return backendGet<Where>(`/api/${ref.kind}/${encodeURIComponent(ref.id)}/where`);
}

export function whereRole(where: Where | null): WhereRole | null {
  if (!where) return null;
  if (where.droppedBy.some((source) => source.method === "chop")) return "wood";
  if (where.drops.length > 0) return "tree";
  return where.droppedBy.length > 0 ? "ore" : null;
}

export function whereRefs(where: Where): EntityRef[] {
  const named: NamedRef[] = [
    ...where.droppedBy,
    ...where.droppedBy.flatMap((source) => [...source.places, ...source.planets]),
    ...where.drops,
    ...where.places,
    ...where.planets,
  ];
  const refs = new Map(named.flatMap(({ ref }) => (ref ? [[ref.id, { kind: ref.kind, id: ref.id }] as const] : [])));
  return [...refs.values()];
}

export function isletMapHref(zone: string, slug: string, item?: string): string {
  return `/starsea?${new URLSearchParams({ zone, islet: slug, ...(item ? { item } : {}) })}`;
}

export function articleFor(name: string): "a" | "an" {
  return /^[aeiou]/i.test(name) ? "an" : "a";
}
