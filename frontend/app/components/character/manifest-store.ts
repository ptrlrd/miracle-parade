import { useEffect, useSyncExternalStore } from "react";
import { readManifest, type CharacterManifest } from "@/lib/character";
import { MODELS_URL } from "@/lib/site";

export const CHARACTER_URL = `${MODELS_URL}/c`;

export type ManifestState =
  | { status: "idle" | "loading" | "missing" }
  | { status: "ready"; manifest: CharacterManifest };

const IDLE: ManifestState = { status: "idle" };

let state: ManifestState = IDLE;
const listeners = new Set<() => void>();

function set(next: ManifestState): void {
  state = next;
  for (const listener of listeners) listener();
}

async function load(): Promise<void> {
  set({ status: "loading" });
  try {
    const response = await fetch(`${CHARACTER_URL}/manifest.json`);
    const manifest = response.ok ? readManifest(await response.json()) : null;
    set(manifest ? { status: "ready", manifest } : { status: "missing" });
  } catch {
    set({ status: "missing" });
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCharacterManifest(wanted = true): ManifestState {
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    () => IDLE,
  );
  useEffect(() => {
    if (wanted && state.status === "idle") void (MODELS_URL ? load() : set({ status: "missing" }));
  }, [wanted]);
  return current;
}
