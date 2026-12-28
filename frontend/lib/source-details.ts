import type { Entity, ExtraDetail } from "@/types/game-data";

export const DETAILS_ROW = "Source details";
export const WORKED_ROW = "Worked example";
export const EXTRA_COPIES_ROW = "Extra copies";
export const MEETING_ROW = "Where you meet them";

export function rowOf(entity: Pick<Entity, "extra">, label: string): ExtraDetail | undefined {
  return entity.extra?.find((row) => row.label.eng === label);
}
