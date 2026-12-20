import { CreatureSizeBars } from "./CreatureSizeBars";
import { FlowerBreedingList } from "./FlowerBreedingList";
import { HairDyeGrid } from "./HairDyeGrid";
import type { DataVisual } from "./types";

const VISUALS: Partial<Record<string, DataVisual>> = {
  "hair-dye": { sections: ["combinations"], View: HairDyeGrid },
  "flower-breeding": { sections: ["pairs"], View: FlowerBreedingList },
  "creature-sizes": { sections: ["fish", "insect", "critter"], View: CreatureSizeBars },
};

export function visualFor(key: string, sectionId: string): DataVisual | undefined {
  const visual = Object.hasOwn(VISUALS, key) ? VISUALS[key] : undefined;
  return visual && visual.sections.includes(sectionId) ? visual : undefined;
}

export type { DataVisual, DataVisualProps } from "./types";
