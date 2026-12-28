import type { Entity, Localized } from "@/types/game-data";

const TYPE_ROW = "Type";
const GRADE_ROW = "Grade";
const REGULAR = "Regular";
const FLOWER = "Flower";
const CROP_RANK = 2;
const TYPE_RANK: Readonly<Record<string, number>> = { Tree: 0, Ore: 1, Shrub: 3, [FLOWER]: 4 };
const LAST_RANK = 5;

export const NAMED_SPECIALTIES = 3;

function rowOf(entity: Entity, label: string): string | undefined {
  return entity.extra?.find((row) => row.label.eng === label)?.value.eng;
}

function rank(entity: Entity): number {
  if (entity.kind === "crop") return CROP_RANK;
  return TYPE_RANK[rowOf(entity, TYPE_ROW) ?? ""] ?? LAST_RANK;
}

function flowerFamily(entity: Entity): string | null {
  if (rowOf(entity, TYPE_ROW) !== FLOWER) return null;
  const words = (entity.name.eng ?? "").trim().split(/\s+/);
  return words.length > 1 ? words.slice(1).join(" ") : words[0];
}

export function rankedSpecialties<E extends Entity>(specialties: readonly E[]): E[] {
  return specialties
    .filter((entity) => entity.kind !== "crop" || (rowOf(entity, GRADE_ROW) ?? REGULAR) === REGULAR)
    .sort((a, b) => rank(a) - rank(b));
}

export function namedSpecialties<E extends Entity>(specialties: readonly E[]): E[] {
  const oneColor = new Map<string, E>();
  for (const entity of rankedSpecialties(specialties)) {
    const key = flowerFamily(entity) ?? entity.id;
    const held = oneColor.get(key);
    if (!held || entity.catalogNo < held.catalogNo) oneColor.set(key, entity);
  }
  return [...oneColor.values()].slice(0, NAMED_SPECIALTIES);
}

const FROM_THE_START = "From the start";
const AFTER_LANDINGS = /^After landing on (\d+) different islets$/i;

export type IsletOpening = { type: "start" } | { type: "landings"; count: number } | { type: "other" };

export function isletOpening(unlock: Localized | null | undefined): IsletOpening | null {
  const rule = unlock?.eng?.trim();
  if (!rule) return null;
  if (rule === FROM_THE_START) return { type: "start" };
  const landings = AFTER_LANDINGS.exec(rule);
  return landings ? { type: "landings", count: Number(landings[1]) } : { type: "other" };
}

export function tierChances(tiers: string): string[] {
  const parts = tiers.split(/\s*·\s*/).filter(Boolean);
  return parts.length > 1 ? parts : [];
}
