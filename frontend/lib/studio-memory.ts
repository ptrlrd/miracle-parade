import { isDraft, type StudioState } from "./studio-state";
import type { CharacterManifest } from "./character";

export type StudioMemory = Map<string, StudioState>;

export const studioMemory: StudioMemory = new Map();

export function memoryKey(slug: string | null): string {
  return slug ?? "you";
}

export function remember(
  memory: StudioMemory,
  key: string,
  manifest: CharacterManifest,
  state: StudioState,
): void {
  if (!isDraft(manifest, state) && state.past.length === 0 && state.future.length === 0 && state.action === null) {
    memory.delete(key);
    return;
  }
  memory.set(key, state);
}

export function recall(memory: StudioMemory, key: string, fresh: StudioState): StudioState {
  const kept = memory.get(key);
  if (!kept) return fresh;
  return {
    ...fresh,
    look: kept.look,
    source: kept.source,
    action: kept.action,
    past: kept.past,
    future: kept.future,
    displaced: kept.displaced,
  };
}
