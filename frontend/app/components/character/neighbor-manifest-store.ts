import { useEffect, useSyncExternalStore } from "react";
import { dressManifestUrl, withCurrentBody, withStance, type DressCharacter } from "@/lib/dress-characters";
import { readManifest } from "@/lib/character";
import { hashString } from "@/lib/placeholder-art";
import { MODELS_URL } from "@/lib/site";
import type { ManifestState } from "./manifest-store";

const IDLE: ManifestState = { status: "idle" };

const states = new Map<number, ManifestState>();
const listeners = new Set<() => void>();

function set(id: number, next: ManifestState): void {
  states.set(id, next);
  for (const listener of listeners) listener();
}

async function load(character: DressCharacter): Promise<void> {
  if (!MODELS_URL) {
    set(character.id, { status: "missing" });
    return;
  }
  set(character.id, { status: "loading" });
  try {
    const response = await fetch(dressManifestUrl(character));
    const text = response.ok ? await response.text() : "";
    const manifest = text ? readManifest(JSON.parse(text)) : null;
    set(
      character.id,
      manifest
        ? { status: "ready", manifest: withCurrentBody(withStance(manifest, character)), version: hashString(text).toString(36) }
        : { status: "missing" },
    );
  } catch {
    set(character.id, { status: "missing" });
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function neighborManifestState(character: DressCharacter): ManifestState {
  return states.get(character.id) ?? IDLE;
}

export function reloadNeighborManifest(character: DressCharacter): void {
  if (neighborManifestState(character).status !== "loading") void load(character);
}

export function useNeighborManifest(character: DressCharacter | null): ManifestState {
  const current = useSyncExternalStore(
    subscribe,
    () => (character ? neighborManifestState(character) : IDLE),
    () => IDLE,
  );
  useEffect(() => {
    if (!character) return;
    const state = neighborManifestState(character);
    if (state.status === "idle" || state.status === "missing") void load(character);
  }, [character]);
  return current;
}
