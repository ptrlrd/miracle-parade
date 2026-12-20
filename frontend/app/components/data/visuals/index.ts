import { HairDyeGrid } from "./HairDyeGrid";
import type { DataVisual } from "./types";

const VISUALS: Partial<Record<string, DataVisual>> = {
  "hair-dye": { section: "combinations", View: HairDyeGrid },
};

export function visualFor(key: string, sectionId: string): DataVisual | undefined {
  const visual = VISUALS[key];
  return visual && visual.section === sectionId ? visual : undefined;
}

export type { DataVisual, DataVisualProps } from "./types";
