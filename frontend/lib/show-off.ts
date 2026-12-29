import type { CharacterManifest } from "./character";
import { showOffAction, type ActionEntry, type AnimIndex } from "./character-actions";
import type { StudioEvent } from "./studio-state";

export const QUICK_CHANGE_MS = 1000;
const SHORTEST_SECONDS = 1.4;
const SET_ORDER = ["dress", "top", "bottom"];

export function dressedSlot(manifest: Pick<CharacterManifest, "pieces" | "sets">, event: StudioEvent): string | null {
  if (event.type === "wear") return manifest.pieces[String(event.id)]?.slot ?? null;
  if (event.type !== "wearSet") return null;
  const pieces = manifest.sets.find((set) => set.slug === event.slug)?.pieces ?? [];
  const slots = new Set(pieces.map((id) => manifest.pieces[String(id)]?.slot));
  return SET_ORDER.find((slot) => slots.has(slot)) ?? null;
}

export function isQuickChange(previous: number | null, now: number): boolean {
  return previous !== null && now - previous < QUICK_CHANGE_MS;
}

export function showOffFor({
  index,
  slot,
  pose,
  reduced,
  unavailable,
}: {
  index: AnimIndex | null;
  slot: string | null;
  pose: string | null;
  reduced: boolean;
  unavailable: ReadonlySet<string>;
}): ActionEntry | null {
  if (!index || slot === null || pose !== null || reduced) return null;
  const action = showOffAction(index, slot);
  return action && !unavailable.has(action.id) ? action : null;
}

export function showOffSeconds(action: Pick<ActionEntry, "duration">): number {
  return action.duration * Math.max(1, Math.ceil(SHORTEST_SECONDS / action.duration));
}
