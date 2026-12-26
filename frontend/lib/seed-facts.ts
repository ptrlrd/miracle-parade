import type { DataMention } from "@/lib/data-tables";
import { grownFrom, regularPlant } from "@/lib/item-cards";
import type { Entity } from "@/types/game-data";

const UNLOCK_ROW = "Unlocked at";
const SKILL_LEVEL = /^Farming Skill Lv\. (\d+)$/;
const FARMING_TABLE = "farming";
const LEVELS_SECTION = "levels";
const GROWTH_ROW = "Growth";

export function seedUnlockLevel(seed: Pick<Entity, "extra">): number | null {
  const row = seed.extra?.find((each) => each.label.eng === UNLOCK_ROW)?.value.eng?.trim() ?? "";
  const level = SKILL_LEVEL.exec(row)?.[1];
  return level ? Number(level) : null;
}

export function namesFinishedLevel(mention: DataMention, words: (finish: number, reach: number) => string): DataMention {
  if (mention.key !== FARMING_TABLE || mention.section.id !== LEVELS_SECTION) return mention;
  return {
    ...mention,
    section: {
      ...mention.section,
      columns: mention.section.columns.map((column) => (column.key === "level" ? { ...column, type: "text" } : column)),
    },
    rows: mention.rows.map((row) =>
      typeof row.level === "number" ? { ...row, level: words(row.level, row.level + 1) } : row,
    ),
  };
}

export function seedGrowth(seed: Pick<Entity, "name">, plants: readonly Entity[]) {
  return regularPlant(grownFrom(seed, plants))?.extra?.find((row) => row.label.eng === GROWTH_ROW);
}
