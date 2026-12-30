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

export interface StageTrouble {
  broken: boolean;
  refused: boolean;
  late: boolean;
}

export type StageEvent = "broken" | "refused" | "late" | "covered";

export const NO_TROUBLE: StageTrouble = { broken: false, refused: false, late: false };

export function stageTrouble(state: StageTrouble, event: StageEvent): StageTrouble {
  if (event === "covered") return state.refused || state.late ? { ...state, refused: false, late: false } : state;
  return state[event] ? state : { ...state, [event]: true };
}

export function inTrouble(state: StageTrouble): boolean {
  return state.broken || state.refused || state.late;
}

export const WAITING_STAGE = "pointer-events-none absolute top-0 left-0 size-px overflow-hidden opacity-0";
