import type { Entity } from "@/types/game-data";

const CROP_ROW = "Crop";

export function isCrop(entity: Pick<Entity, "kind" | "extra">): boolean {
  return entity.kind === "crop" || (entity.kind === "forage" && Boolean(entity.extra?.some((row) => row.label.eng === CROP_ROW)));
}
