import { useEffect, useSyncExternalStore } from "react";
import { readManifest, type CharacterManifest } from "@/lib/character";
import { hashString } from "@/lib/placeholder-art";
import { MODELS_URL } from "@/lib/site";

export const CHARACTER_URL = `${MODELS_URL}/c`;

export type ManifestState =
  | { status: "idle" | "loading" | "missing" }
  | { status: "ready"; manifest: CharacterManifest; version: string };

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
    const text = response.ok ? await response.text() : "";
    const manifest = text ? readManifest(JSON.parse(text)) : null;
    set(
      manifest
        ? { status: "ready", manifest, version: hashString(text).toString(36) }
        : { status: "missing" },
    );
  } catch {
    set({ status: "missing" });
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function reloadManifest(): void {
  if (state.status !== "loading") void load();
}

export function settledManifest(): Promise<ManifestState> {
  if (state.status === "ready" || state.status === "missing") return Promise.resolve(state);
  if (state.status === "idle") void (MODELS_URL ? load() : set({ status: "missing" }));
  return new Promise((resolve) => {
    const stop = subscribe(() => {
      if (state.status !== "ready" && state.status !== "missing") return;
      stop();
      resolve(state);
    });
  });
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
