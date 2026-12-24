import type { CharacterPiece, WornPiece } from "./character";

export const COVERING_SLOTS: readonly string[] = ["dress", "top", "bottom", "shoes"];

export type DressVerdict = "apply" | "refuse";

export function mustBeLoaded(piece: CharacterPiece): boolean {
  return piece.starter || COVERING_SLOTS.includes(piece.slot);
}

export function dressVerdict(worn: readonly WornPiece[], loaded: readonly boolean[]): DressVerdict {
  let covered = false;
  for (const [at, entry] of worn.entries()) {
    if (!mustBeLoaded(entry.piece)) continue;
    if (!loaded[at]) return "refuse";
    covered = true;
  }
  return covered ? "apply" : "refuse";
}

export type StageOutcome = "keep" | "unavailable";

export function refusalOutcome(shownBefore: boolean): StageOutcome {
  return shownBefore ? "keep" : "unavailable";
}
