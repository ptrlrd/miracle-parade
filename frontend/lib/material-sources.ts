import type { Locale } from "@/i18n/locales";
import { localize } from "@/lib/localize";
import { firstSource } from "@/lib/source-names";
import type { NamedRef, Where } from "@/lib/where";
import type { Entity, EntityRef } from "@/types/game-data";

export const PLACES_NAMED = 3;
const SOURCE_ROWS = ["Obtained from", "How to get"];
const RECOMMENDED = /^[^:：]{1,24}[:：]\s*/;
const RECOMMENDED_ENGLISH = /^Recommended:/;

export type MaterialSource =
  | { type: "named"; named: NamedRef[]; more: number }
  | { type: "refs"; refs: EntityRef[]; more: number }
  | { type: "text"; text: string };

function shown<T>(list: readonly T[]): { first: T[]; more: number } {
  return { first: list.slice(0, PLACES_NAMED), more: Math.max(0, list.length - PLACES_NAMED) };
}

export function materialSource(material: Entity, where: Where | null, locale: Locale): MaterialSource | null {
  const trees = (where?.droppedBy ?? []).filter((source) => source.method === "chop");
  const named: NamedRef[] = trees.length > 0 ? trees : [...(where?.places ?? []), ...(where?.planets ?? [])];
  if (named.length > 0) {
    const { first, more } = shown(named);
    return { type: "named", named: first, more };
  }
  if (material.kind === "critter") {
    const biomes = new Map(material.spawn.flatMap((rule) => rule.biomes).map((biome) => [biome.id, biome]));
    const { first, more } = shown([...biomes.values()]);
    if (first.length > 0) return { type: "refs", refs: first, more };
  }
  const row = SOURCE_ROWS.map((label) => material.extra?.find((each) => each.label.eng === label)?.value).find(Boolean);
  const text = firstSource(localize(row, locale));
  const plain = RECOMMENDED_ENGLISH.test(row?.eng ?? "") ? text.replace(RECOMMENDED, "") : text;
  return plain ? { type: "text", text: plain } : null;
}
