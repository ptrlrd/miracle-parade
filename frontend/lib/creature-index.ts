import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { listEntitiesFor } from "@/lib/api";
import { BACKEND_TAG, backendGetShared, backendUrl, deferDuringBuild } from "@/lib/backend";
import type { DataMention, DataTable } from "@/lib/data-tables";
import { rowIsletName } from "@/lib/islets";
import { SEASONS, type Critter, type CritterCategory, type HourRange, type Season } from "@/types/game-data";

const STARSEA = "planetoid.starsea";
const ISLETS_TABLE = "islets";
const CATCHING_TABLE = "catching";
const FISH_SECTION = "fish";
const DAY_HOURS = 24;

export const NEARBY_SHOWN = 6;

export interface CreatureSketch {
  id: string;
  no: number;
  category: CritterCategory;
  habitat: string | null;
  planets: string[];
  starsea: boolean;
  islets: string[];
  hours: number[];
  seasons: Season[];
  price: number;
}

function openHours(ranges: readonly HourRange[] | undefined): number[] {
  const every = Array.from({ length: DAY_HOURS }, (_, hour) => hour);
  if (!ranges || ranges.length === 0) return every;
  return every.filter((hour) =>
    ranges.some(([start, end]) => (start <= end ? hour >= start && hour < end : hour >= start || hour < end)),
  );
}

export function sketchCreatures(creatures: readonly Critter[], islets: DataTable | null): CreatureSketch[] {
  const homes = new Map<string, Set<string>>();
  for (const row of (islets?.sections ?? []).flatMap((section) => section.rows)) {
    const islet = rowIsletName(row);
    if (!islet || !Array.isArray(row.creatures)) continue;
    for (const { ref } of row.creatures) {
      if (ref) homes.set(ref, (homes.get(ref) ?? new Set()).add(islet));
    }
  }
  return creatures.map((creature) => {
    const places = new Set(creature.spawn.flatMap((rule) => rule.biomes.map((biome) => biome.id)));
    const seasons = new Set(creature.spawn.flatMap((rule) => (rule.seasons?.length ? rule.seasons : SEASONS)));
    const hours = new Set(creature.spawn.flatMap((rule) => openHours(rule.hours)));
    return {
      id: creature.id,
      no: creature.catalogNo,
      category: creature.category,
      habitat: creature.habitat ?? null,
      planets: [...places].filter((id) => id !== STARSEA),
      starsea: places.has(STARSEA),
      islets: [...(homes.get(creature.id) ?? [])],
      hours: [...hours],
      seasons: SEASONS.filter((season) => seasons.has(season)),
      price: creature.sellPrice.value ?? -1,
    };
  });
}

async function cachedSketches(): Promise<CreatureSketch[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  cacheTag(BACKEND_TAG);
  const [creatures, islets] = await Promise.all([
    listEntitiesFor("critter", DEFAULT_LOCALE),
    backendGetShared<DataTable>(`/api/datasets/${ISLETS_TABLE}?langs=${DEFAULT_LOCALE}`),
  ]);
  return sketchCreatures(creatures, islets);
}

export async function creatureSketches(): Promise<CreatureSketch[]> {
  if (!backendUrl()) return sketchCreatures(await listEntitiesFor("critter", DEFAULT_LOCALE), null);
  await deferDuringBuild();
  return cachedSketches().catch(() => []);
}

function shares<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.some((each) => b.includes(each));
}

function covers<T>(all: readonly T[], some: readonly T[]): boolean {
  return some.every((each) => all.includes(each));
}

export function sharesPlace(a: CreatureSketch, b: CreatureSketch): boolean {
  if (shares(a.planets, b.planets)) return true;
  if (!a.starsea || !b.starsea) return false;
  if (a.islets.length > 0 && b.islets.length > 0) return shares(a.islets, b.islets);
  return a.planets.length > 0 || b.planets.length > 0;
}

function meets(a: CreatureSketch, b: CreatureSketch): boolean {
  return sharesPlace(a, b) && shares(a.seasons, b.seasons) && shares(a.hours, b.hours);
}

const byPrice = (a: CreatureSketch, b: CreatureSketch) => b.price - a.price || a.no - b.no;

export function sameShadow(sketches: readonly CreatureSketch[], id: string, group: readonly string[]): string[] {
  const own = sketches.find((each) => each.id === id);
  if (!own) return [];
  return sketches
    .filter((each) => each.id !== id && group.includes(each.id) && meets(own, each))
    .sort(byPrice)
    .map((each) => each.id);
}

export function whileThere(sketches: readonly CreatureSketch[], id: string): string[] {
  const own = sketches.find((each) => each.id === id);
  if (!own?.habitat) return [];
  const always = (each: CreatureSketch) => covers(each.seasons, own.seasons) && covers(each.hours, own.hours);
  return sketches
    .filter(
      (each) => each.id !== id && each.category === own.category && each.habitat === own.habitat && meets(own, each),
    )
    .sort((a, b) => Number(always(b)) - Number(always(a)) || byPrice(a, b))
    .slice(0, NEARBY_SHOWN)
    .map((each) => each.id);
}

export function shadowGroup(mentions: readonly DataMention[]): DataMention["rows"][number] | null {
  return (
    mentions.find((mention) => mention.key === CATCHING_TABLE && mention.section.id === FISH_SECTION)?.rows[0] ?? null
  );
}
