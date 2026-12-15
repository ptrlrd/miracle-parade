import { useEffect, useSyncExternalStore } from "react";
import { readAnimIndex, type AnimIndex } from "@/lib/character-actions";
import { MODELS_URL } from "@/lib/site";
import { CHARACTER_URL } from "./manifest-store";

export type ActionsState =
  | { status: "idle" | "loading" | "missing" }
  | { status: "ready"; index: AnimIndex };

const IDLE: ActionsState = { status: "idle" };

let state: ActionsState = IDLE;
const listeners = new Set<() => void>();

function set(next: ActionsState): void {
  state = next;
  for (const listener of listeners) listener();
}

async function load(): Promise<void> {
  set({ status: "loading" });
  try {
    const response = await fetch(`${CHARACTER_URL}/anim/index.json`);
    const index = response.ok ? readAnimIndex(await response.json()) : null;
    set(index ? { status: "ready", index } : { status: "missing" });
  } catch {
    set({ status: "missing" });
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCharacterActions(wanted = true): ActionsState {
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
