import {
  SEASONS,
  WEATHERS,
  type Critter,
  type CritterCategory,
  type HourRange,
  type Season,
  type SpawnRule,
  type Weather,
} from "@/types/game-data";

const STARSEA = "planetoid.starsea";
const GROUPS: readonly CritterCategory[] = ["fish", "bug", "critter"];

export interface CreatureRow {
  creature: Critter;
  hours: readonly HourRange[];
  seasons: readonly Season[];
  weather: readonly Weather[];
  price: number | null;
}

export interface CreatureGroup {
  category: CritterCategory;
  rows: CreatureRow[];
}

function limits<T>(chosen: readonly T[] | undefined, all: readonly T[]): readonly T[] {
  return chosen && chosen.length > 0 && chosen.length < all.length ? chosen : [];
}

function starseaRule(creature: Critter): SpawnRule | undefined {
  return creature.spawn.find((rule) => rule.biomes.some((biome) => biome.id === STARSEA)) ?? creature.spawn[0];
}

export function creatureRow(creature: Critter): CreatureRow {
  const rule = starseaRule(creature);
  return {
    creature,
    hours: rule?.hours ?? [],
    seasons: limits(rule?.seasons, SEASONS),
    weather: limits(rule?.weather, WEATHERS),
    price: creature.sellPrice.value,
  };
}

const isLimited = (row: CreatureRow) => row.hours.length + row.seasons.length + row.weather.length > 0;

export function creatureGroups(creatures: readonly Critter[]): CreatureGroup[] {
  return GROUPS.map((category) => ({
    category,
    rows: creatures
      .filter((creature) => creature.category === category)
      .map(creatureRow)
      .sort(
        (a, b) =>
          Number(isLimited(b)) - Number(isLimited(a)) ||
          (b.price ?? -1) - (a.price ?? -1) ||
          a.creature.catalogNo - b.creature.catalogNo,
      ),
  })).filter((group) => group.rows.length > 0);
}
