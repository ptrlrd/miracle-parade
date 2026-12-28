import type { Entity, ExtraDetail } from "@/types/game-data";

export const DETAILS_ROW = "Source details";
export const WORKED_ROW = "Worked example";

export function rowOf(entity: Pick<Entity, "extra">, label: string): ExtraDetail | undefined {
  return entity.extra?.find((row) => row.label.eng === label);
}
