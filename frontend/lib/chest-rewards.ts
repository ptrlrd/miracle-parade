import type { Entity } from "@/types/game-data";

const CHEST = /^(.+) Starsea Voyage Surprise Chest\b/;
const OBTAINED_ROW = "Obtained from";
const SEVERAL_SOURCES = /\s*[;；]\s*/;

export const CHEST_REWARD_KINDS = ["furniture", "forage", "item"] as const;

function sourceLabels(entity: Entity): string[] {
  const listed = "sources" in entity ? (entity.sources?.value ?? []).map((source) => source.label.eng ?? "") : [];
  const written = (entity.extra ?? []).filter((row) => row.label.eng === OBTAINED_ROW).map((row) => row.value.eng ?? "");
  return [...listed, ...written].flatMap((label) => label.split(SEVERAL_SOURCES));
}

function zoneOf(label: string): string | null {
  const voyage = CHEST.exec(label.trim())?.[1];
  return voyage ? voyage.toLowerCase().replace(/[^a-z0-9]+/g, "-") : null;
}

export function chestRewards(entities: readonly Entity[], zoneSection: string): Entity[] {
  return entities.filter((entity) =>
    sourceLabels(entity).some((label) => {
      const zone = zoneOf(label);
      return zone !== null && zoneSection.startsWith(`${zone}-`);
    }),
  );
}
