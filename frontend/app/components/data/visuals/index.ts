import { HairDyeGrid } from "./HairDyeGrid";
import type { DataVisual } from "./types";

const VISUALS: Partial<Record<string, DataVisual>> = {
  "hair-dye": { sections: ["combinations"], View: HairDyeGrid },
};

export function visualFor(key: string, sectionId: string): DataVisual | undefined {
  const visual = VISUALS[key];
  return visual && visual.sections.includes(sectionId) ? visual : undefined;
}

export type { DataVisual, DataVisualProps } from "./types";
