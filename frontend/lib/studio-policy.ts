import type { DressCharacter } from "./dress-characters";
import { savedLooksKeyFor } from "./saved-looks";

export interface StudioPolicy {
  savedLooksKey: string;
  readsPlayerLook: boolean;
  writesPlayerLook: boolean;
  appearance: boolean;
  imports: boolean;
  poses: boolean;
  random: boolean;
  minicorner: boolean;
  neverBare: boolean;
  hideEmptyCategories: boolean;
}

export function studioPolicy(character: DressCharacter | null): StudioPolicy {
  const player = character === null;
  return {
    savedLooksKey: savedLooksKeyFor(character?.slug ?? null),
    readsPlayerLook: player,
    writesPlayerLook: player,
    appearance: player,
    imports: player,
    poses: true,
    random: player,
    minicorner: player,
    neverBare: !player,
    hideEmptyCategories: !player,
  };
}
